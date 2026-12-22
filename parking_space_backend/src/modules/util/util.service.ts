/**
 * Util service — domain logic for the small cross-cutting helpers.
 *
 * Pincode lookups are proxied through the backend because the upstream
 * `api.postalpincode.in` frequently serves expired SSL certs, which break
 * browser fetch() with ERR_CERT_DATE_INVALID. We tolerate that with an
 * insecure agent (the postal data is public and non-sensitive).
 */
import https from 'node:https';
import { prisma } from '../../lib/prisma.js';
import { DISPLAY_ID_PREFIX, nextDisplayId } from '../../lib/displayId.js';
import { Conflict, HttpError } from '../../lib/http.js';
import type { LeadInput } from './util.schema.js';

const insecureAgent = new https.Agent({ rejectUnauthorized: false });

interface PostOffice {
  Name?: string;
  Block?: string;
  Division?: string;
  District?: string;
  State?: string;
  Country?: string;
  Pincode?: string;
}

export interface PincodeLookup {
  pincode: string;
  /**
   * Best-effort City / Town. The India Post API has no exact "city" field, so we
   * use the postal Block (the town/mandal — e.g. "Rajahmundry" when the District
   * is "East Godavari"), falling back to Division/District. Editable in the form.
   */
  city: string;
  district: string;
  state: string;
  area: string;
  places: { name: string; district: string; state: string }[];
}

/**
 * Resolve a Google Maps URL (or short link like https://maps.app.goo.gl/XYZ) to
 * latitude/longitude. Short links redirect to a full URL that embeds the coords
 * in the usual `@lat,lng,zoom` pattern — we just follow the redirects and
 * scrape the pattern. Short-link resolution has to happen server-side because
 * Google's CDN doesn't send CORS headers for these responses.
 */
const LATLNG_PATTERNS: RegExp[] = [
  /@(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)/,              // /maps/@LAT,LNG,ZOOM
  /!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)/,          // /place/.../!3dLAT!4dLNG
  /[?&](?:ll|q|center|destination)=(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)/, // ?q=LAT,LNG
];
const extractLatLng = (url: string): { lat: number; lng: number } | null => {
  for (const re of LATLNG_PATTERNS) {
    const m = url.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        return { lat, lng };
      }
    }
  }
  return null;
};

export const resolveMapsUrl = async (raw: string): Promise<{ lat: number; lng: number; resolvedUrl: string }> => {
  const url = String(raw ?? '').trim();
  if (!url) throw new HttpError(400, 'Google Maps URL is required', 'BAD_URL');
  if (url.length > 500) throw new HttpError(400, 'URL is too long', 'BAD_URL');

  // Fast path: coords already in the URL (customer pasted the long form).
  const immediate = extractLatLng(url);
  if (immediate) return { ...immediate, resolvedUrl: url };

  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new HttpError(400, 'Not a valid URL', 'BAD_URL'); }
  // Only accept Google Maps hosts to avoid turning this into an open redirect
  // resolver anyone could point at internal services.
  const allowedHosts = ['maps.app.goo.gl', 'goo.gl', 'maps.google.com', 'www.google.com', 'google.com'];
  if (!allowedHosts.includes(parsed.hostname)) {
    throw new HttpError(400, 'Only Google Maps links are supported', 'BAD_HOST');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AutoSahay/1.0' },
    });
    const finalUrl = res.url || url;
    // Try the redirected URL first.
    const fromUrl = extractLatLng(finalUrl);
    if (fromUrl) return { ...fromUrl, resolvedUrl: finalUrl };
    // Google sometimes carries the coordinates only in the HTML (anchor meta /
    // schema.org data); scan the body as a last resort.
    const body = await res.text().catch(() => '');
    const fromBody = extractLatLng(body);
    if (fromBody) return { ...fromBody, resolvedUrl: finalUrl };
    throw new HttpError(422, "Couldn't find coordinates in that link. Paste the full URL from Google Maps instead.", 'NO_COORDS');
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(502, "Couldn't reach Google Maps. Try again or paste the full URL.", 'MAPS_FETCH_FAILED');
  } finally {
    clearTimeout(timer);
  }
};

export const lookupPincode = async (raw: string): Promise<PincodeLookup> => {
  const pincode = String(raw).replace(/\D/g, '');
  if (pincode.length !== 6) {
    throw new HttpError(400, 'Pincode must be 6 digits', 'BAD_PINCODE');
  }

  let data: Array<{ Status?: string; PostOffice?: PostOffice[] | null }>;
  try {
    const response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, {
      // @ts-expect-error — node fetch accepts dispatcher/agent in this runtime
      agent: insecureAgent,
    });
    if (!response.ok) throw new Error(`Upstream ${response.status}`);
    data = (await response.json()) as Array<{ Status?: string; PostOffice?: PostOffice[] | null }>;
  } catch {
    // Don't surface a 500 — clients fall back to manual entry on a 502.
    throw new HttpError(502, 'Upstream pincode service unreachable', 'PINCODE_LOOKUP_FAILED');
  }

  const first = data?.[0];
  const offices = first?.PostOffice ?? [];
  if (first?.Status !== 'Success' || offices.length === 0) {
    throw new HttpError(404, 'Pincode not found', 'PINCODE_NOT_FOUND');
  }

  const po = offices[0];
  const district = po.District ?? po.Block ?? po.Name ?? '';
  // Best-effort City / Town. The postal Division is the cleanest city name
  // ("Rajahmundry", "Visakhapatnam", "Hyderabad City"); Block is noisier
  // ("Rajahmundry (Urban)", "Khairatabad"). Strip postal suffixes; fall back to
  // Block, then District. Stays editable in the form.
  const clean = (s?: string) =>
    (s ?? '')
      .replace(/\s*\([^)]*\)\s*$/, '')      // drop trailing "(Urban)", "(mdl)", …
      .replace(/\s+(urban|rural|city)$/i, '') // drop stray "Urban"/"Rural"/"City"
      .trim();
  const city = clean(po.Division) || clean(po.Block) || district;
  return {
    pincode,
    city,
    district,
    state: po.State ?? '',
    area:  po.Name ?? po.Block ?? '',
    places: offices.map((p) => ({
      name:     p.Name ?? '',
      district: p.District ?? '',
      state:    p.State ?? '',
    })),
  };
};

/**
 * Persist a "List your space" lead (reviewable on the admin Vendors/Requests
 * page) plus an audit-log entry.
 *
 * Owner identity (name/email/phone) and KYC are deduped since 2026-12-08:
 *   - For authenticated submissions the owner fields are read from the User
 *     row (and snapshotted onto the lead for admin audit). Clients that omit
 *     them in the body are supported and preferred.
 *   - Aadhaar lives on UserKyc (1:1 with User). The first submission that
 *     carries aadhaar upserts it; subsequent leads inherit it from there.
 */
export const createVendorLead = async (
  data: LeadInput,
  meta: { ip?: string; userAgent?: string | null; userId?: string | null },
) => {
  // Resolve owner identity. For authed submissions the User row is the
  // source of truth; body values are a fallback only (and shouldn't be
  // trusted to change what we store about the signed-in person).
  let ownerName  = data.fullName ?? '';
  let ownerEmail = data.email ?? '';
  let ownerPhone = data.phone ?? '';
  let kyc: { aadharNumber: string | null; aadharDocUrl: string | null } | null = null;

  if (meta.userId) {
    // One round-trip pulls everything we need: owner identity + any
    // existing KYC. Composite { select } keeps the payload small.
    const user = await prisma.user.findUnique({
      where:  { id: meta.userId },
      select: {
        fullName: true, email: true, phone: true,
        kyc: { select: { aadharNumber: true, aadharDocUrl: true } },
      },
    });
    if (!user) throw Conflict('Signed-in account no longer exists');
    ownerName  = user.fullName ?? ownerName;
    ownerEmail = user.email    ?? ownerEmail;
    ownerPhone = (user.phone   ?? ownerPhone)?.replace(/\D/g, '').slice(-10) || ownerPhone;
    kyc        = user.kyc ?? null;

    // If this submission is the first to carry KYC for the user, persist it
    // once at the User level so every future lead inherits it for free.
    if (!kyc && (data.aadharNumber || data.aadharDocUrl)) {
      kyc = await prisma.userKyc.upsert({
        where:  { userId: meta.userId },
        update: {
          aadharNumber: data.aadharNumber ?? null,
          aadharDocUrl: data.aadharDocUrl ?? null,
        },
        create: {
          userId:       meta.userId,
          aadharNumber: data.aadharNumber ?? null,
          aadharDocUrl: data.aadharDocUrl ?? null,
        },
        select: { aadharNumber: true, aadharDocUrl: true },
      });
    }
  }

  // Block repeats: the same account (or, for guest service leads, the same
  // email) already has a PENDING request for this business. Name match is
  // case-insensitive (MySQL default collation). Once the team approves or
  // rejects it, a new request is allowed.
  const duplicate = await prisma.vendorLead.findFirst({
    where: {
      leadType:     data.leadType,
      status:       'PENDING',
      businessName: data.businessName,
      ...(meta.userId ? { userId: meta.userId } : { email: ownerEmail }),
    },
    select: { id: true },
  });
  if (duplicate) {
    throw Conflict('We already have your request for this place. Our team will call you within 24 hours.');
  }

  // Keep slotsApprox in sync with the submitted slot groups so the existing
  // stat / summary cards on admin stay accurate.
  const totalFromGroups = (data.slotGroups ?? []).reduce((n, g) => n + g.count, 0);
  const slotsApprox = totalFromGroups || data.slotsApprox || null;

  const lead = await prisma.vendorLead.create({
    data: {
      displayId:       await nextDisplayId(DISPLAY_ID_PREFIX.VENDOR_LEAD),
      userId:          meta.userId ?? null,
      leadType:        data.leadType,
      serviceCategory: data.serviceCategory ?? null,

      businessName: data.businessName,
      // Owner identity — snapshotted from the resolved values above so the
      // admin review UI still sees the exact person this came from, even
      // if that User row is later edited.
      fullName:     ownerName  || null,
      email:        ownerEmail || null,
      phone:        ownerPhone || null,
      city:         data.city,

      businessPhone:   data.businessPhone   ?? null,
      businessAddress: data.businessAddress ?? null,
      // Mirror KYC onto the lead row so admin still sees it at a glance,
      // but the source of truth is UserKyc.
      aadharNumber:    kyc?.aadharNumber ?? data.aadharNumber ?? null,
      aadharDocUrl:    kyc?.aadharDocUrl ?? data.aadharDocUrl ?? null,

      pincode:      data.pincode     ?? null,
      state:        data.state       ?? null,
      district:     data.district    ?? null,
      area:         data.area        ?? null,
      addressLine:  data.addressLine ?? null,

      spaceName:       data.spaceName       ?? null,
      landmark:        data.landmark        ?? null,
      description:     data.description     ?? null,
      mapsUrl:         data.mapsUrl         ?? null,
      latitude:        data.latitude        ?? null,
      longitude:       data.longitude       ?? null,

      // Prisma Json: undefined = NULL, so null arrays become NULL columns.
      photos:     data.photos     ?? undefined,
      amenityIds: data.amenityIds ?? undefined,
      slotGroups: data.slotGroups ?? undefined,

      slotsApprox,
      notes: data.notes ?? null,
    },
  });
  await prisma.auditLog.create({
    data: {
      actorId:  meta.userId ?? null,
      action:   'VENDOR_LEAD_SUBMIT',
      entity:   'VendorLead',
      entityId: lead.id,
      ip:       meta.ip,
      metadata: JSON.stringify({
        email:        ownerEmail,
        businessName: data.businessName,
        userAgent:    meta.userAgent ?? null,
      }),
    },
  });
  return lead;
};

import type { Prisma } from '@prisma/client';
/**
 * Vendor service — business logic for the vendor portal: profile, locations,
 * slots, images, amenities, commission summary and direct (walk-in) bookings.
 * All persistence goes through Prisma; no HTTP concerns live here.
 */
import { prisma } from '../../lib/prisma.js';
import { pageMeta, readPage } from '../../lib/paginate.js';
import { cachedRead } from '../../lib/readCache.js';
import { DISPLAY_ID_PREFIX, nextDisplayId } from '../../lib/displayId.js';
import { nextSlotCode } from '../../lib/slotCode.js';
import { BadRequest, Conflict, Forbidden, NotFound } from '../../lib/http.js';
import { calculateBookingAmount } from '../../lib/pricing.js';
import { getCommissionRate, commissionFor } from '../../lib/commission.js';
import { resolveDateRange } from '../../lib/dateRange.js';
import { deleteImageByUrl, storeImageBuffer, deleteDocumentByUrl } from '../../lib/images.js';
import { parsePendingEdits, mergePendingEdits, editChangesAnything, PROFILE_EDIT_FIELDS } from '../../lib/pendingEdits.js';
import {
  USER_FIELDS,
  type UserField,
  type AadhaarUploadInput,
  type UserKycUpdateInput,
  type LocationInput,
  type SlotInput,
  type SlotUpdateInput,
  type DirectBookingInput,
  type EditGuestInput,
} from './vendor.schema.js';

const VENDOR_USER_SELECT = { fullName: true, email: true, phone: true, avatarUrl: true } as const;

// ── Profile ──────────────────────────────────────────────────────────────────
export const getProfile = async (userId: string) => {
  const vendor = await prisma.vendor.findUnique({
    where: { userId },
    include: { user: { select: VENDOR_USER_SELECT }, kyc: true },
  });
  if (!vendor) throw NotFound('Vendor profile not found');
  return vendor;
};

export const updateProfile = async (userId: string, body: Record<string, unknown>) => {
  const vendor = await prisma.vendor.findUniqueOrThrow({
    where: { userId },
    include: { user: { select: { id: true, fullName: true, email: true, phone: true } }, kyc: true },
  });

  if (vendor.status === 'APPROVED') {
    // Live account — queue the edit for admin review WITHOUT touching live fields.
    // Accumulate a LIST of requests so a vendor can submit several modifications
    // before an admin acts; the admin sees every one and approves/rejects the set.
    // KYC (aadharNumber/aadharDocUrl) bypasses this queue — it goes directly to
    // VendorKyc via the /vendor/me/kyc endpoint.
    const requests = parsePendingEdits(vendor.pendingProfileData as string | null);
    const snapshot: Record<string, unknown> = {
      fullName: vendor.user.fullName, phone: vendor.user.phone, email: vendor.user.email,
      businessName: vendor.businessName, contactPhone: vendor.contactPhone, address: vendor.address,
    };
    const baseline = { ...snapshot, ...mergePendingEdits(requests) };
    if (editChangesAnything(baseline, body, PROFILE_EDIT_FIELDS)) {
      requests.push({ data: body, submittedAt: new Date().toISOString() });
      await prisma.vendor.update({
        where: { userId },
        data: { pendingProfileData: JSON.stringify(requests) },
      });
    }
  } else {
    // Separate user fields from vendor fields
    const userUpdate: Partial<Record<UserField, string>> = {};
    const vendorUpdate: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(body)) {
      if (value === undefined || value === null || value === '') continue;
      if ((USER_FIELDS as readonly string[]).includes(key)) {
        userUpdate[key as UserField] = value as string;
      } else {
        vendorUpdate[key] = value;
      }
    }

    if (Object.keys(userUpdate).length > 0) {
      await prisma.user.update({ where: { id: vendor.user.id }, data: userUpdate });
    }
    if (Object.keys(vendorUpdate).length > 0) {
      await prisma.vendor.update({ where: { userId }, data: vendorUpdate });
    }
  }

  return prisma.vendor.findUniqueOrThrow({
    where: { userId },
    include: { user: { select: VENDOR_USER_SELECT } },
  });
};

/**
 * Vendor withdraws their own pending profile edit request(s) before an admin
 * acts on them. Clears the queue and cleans up any newly-uploaded Aadhaar docs
 * that were never applied (so orphan files don't linger in storage).
 */
export const withdrawProfileEdits = async (userId: string) => {
  const vendor = await prisma.vendor.findUniqueOrThrow({ where: { userId }, include: { kyc: true } });
  const requests = parsePendingEdits(vendor.pendingProfileData as string | null);
  if (requests.length === 0) throw BadRequest('No pending profile changes to withdraw');

  // Delete any uploaded-but-never-applied Aadhaar docs from storage.
  const liveKycDoc = vendor.kyc?.aadharDocUrl ?? null;
  const docs = new Set<string>();
  for (const r of requests) {
    const url = String((r.data as Record<string, unknown>)?.aadharDocUrl ?? '').trim();
    if (url && url !== liveKycDoc) docs.add(url);
  }
  for (const url of docs) await deleteDocumentByUrl(url).catch(() => {});

  return prisma.vendor.update({
    where: { userId },
    data: { pendingProfileData: null },
    include: { user: { select: VENDOR_USER_SELECT } },
  });
};

/**
 * Read the KYC record for the signed-in user.
 * - Approved vendors: returns VendorKyc (source of truth) with a normalised shape.
 * - Lead-only users: returns UserKyc. Returns null if neither exists.
 */
export const getUserKyc = async (userId: string) => {
  const vendor = await prisma.vendor.findUnique({
    where:  { userId },
    select: { id: true, kyc: { select: { aadharNumber: true, aadharDocUrl: true, status: true, verifiedAt: true, updatedAt: true } } },
  });
  if (vendor) {
    if (!vendor.kyc) return null;
    // Normalise to the same shape the frontend expects for UserKyc, adding status.
    return {
      aadharNumber: vendor.kyc.aadharNumber,
      aadharDocUrl: vendor.kyc.aadharDocUrl,
      verifiedAt:   vendor.kyc.status === 'VERIFIED' ? vendor.kyc.verifiedAt : null,
      status:       vendor.kyc.status,
      updatedAt:    vendor.kyc.updatedAt,
    };
  }
  return prisma.userKyc.findUnique({
    where:  { userId },
    select: { aadharNumber: true, aadharDocUrl: true, verifiedAt: true, updatedAt: true },
  });
};

/**
 * Upsert KYC for the signed-in user.
 * - Approved vendors: writes to VendorKyc (source of truth). Sets status
 *   PENDING_REVIEW so the admin reviews the new doc before verifying again.
 * - Lead-only users (no Vendor row yet): writes to UserKyc. When their lead
 *   is later approved, approveLeadToLive seeds VendorKyc from the lead data.
 */
export const updateUserKyc = async (userId: string, body: UserKycUpdateInput) => {
  const aadharNumber = body.aadharNumber?.trim() || null;
  const aadharDocUrl = body.aadharDocUrl?.trim() || null;

  const vendor = await prisma.vendor.findUnique({
    where:  { userId },
    select: { id: true, kyc: true },
  });

  if (vendor) {
    // Approved vendor — write to VendorKyc.
    const existingDoc = vendor.kyc?.aadharDocUrl ?? null;
    if (existingDoc && existingDoc !== aadharDocUrl) {
      await deleteDocumentByUrl(existingDoc).catch(() => {});
    }
    const result = await prisma.vendorKyc.upsert({
      where:  { vendorId: vendor.id },
      update: { aadharNumber, aadharDocUrl, status: 'PENDING_REVIEW', verifiedAt: null, verifiedById: null },
      create: { vendorId: vendor.id, aadharNumber, aadharDocUrl, status: 'PENDING_REVIEW' },
      select: { aadharNumber: true, aadharDocUrl: true, status: true, verifiedAt: true, updatedAt: true },
    });
    return result;
  }

  // Lead-only user — write to UserKyc.
  const existingUserKyc = await prisma.userKyc.findUnique({
    where:  { userId },
    select: { aadharDocUrl: true },
  });
  if (existingUserKyc?.aadharDocUrl && existingUserKyc.aadharDocUrl !== aadharDocUrl) {
    await deleteDocumentByUrl(existingUserKyc.aadharDocUrl).catch(() => {});
  }
  return prisma.userKyc.upsert({
    where:  { userId },
    update: { aadharNumber, aadharDocUrl, verifiedAt: null },
    create: { userId, aadharNumber, aadharDocUrl },
    select: { aadharNumber: true, aadharDocUrl: true, verifiedAt: true, updatedAt: true },
  });
};

export const uploadAadhaar = async (userId: string, body: AadhaarUploadInput) => {
  const vendor = await prisma.vendor.findUniqueOrThrow({
    where: { userId },
    include: { kyc: true },
  });
  const existingDoc = vendor.kyc?.aadharDocUrl ?? null;
  if (existingDoc && existingDoc !== body.aadharDocUrl) {
    await deleteDocumentByUrl(existingDoc).catch(() => {});
  }
  await prisma.vendorKyc.upsert({
    where:  { vendorId: vendor.id },
    update: {
      aadharNumber: body.aadharNumber ?? vendor.kyc?.aadharNumber ?? null,
      aadharDocUrl: body.aadharDocUrl,
      status:       'PENDING_REVIEW',
      verifiedAt:   null,
      verifiedById: null,
    },
    create: {
      vendorId:     vendor.id,
      aadharNumber: body.aadharNumber ?? null,
      aadharDocUrl: body.aadharDocUrl,
      status:       'PENDING_REVIEW',
    },
  });
  return prisma.vendor.findUniqueOrThrow({
    where: { userId },
    include: { user: { select: VENDOR_USER_SELECT }, kyc: true },
  });
};

// ── Ownership guards ───────────────────────────────────────────────────────
export const ensureOwnLocation = async (vendorUserId: string, locationId: string) => {
  const loc = await prisma.parkingLocation.findFirst({
    where: { id: locationId, vendor: { userId: vendorUserId } },
  });
  if (!loc) throw Forbidden('Not your location');
  return loc;
};

export const ensureOwnSlot = async (vendorUserId: string, slotId: string) => {
  const slot = await prisma.slot.findUnique({
    where: { id: slotId },
    include: { location: { include: { vendor: true } } },
  });
  if (!slot || slot.location.vendor.userId !== vendorUserId) throw Forbidden();
  return slot;
};

// ── Locations ────────────────────────────────────────────────────────────────
export const createLocation = async (userId: string, body: LocationInput) => {
  const vendor = await prisma.vendor.findUniqueOrThrow({ where: { userId } });
  return prisma.parkingLocation.create({
    data: {
      displayId: await nextDisplayId(DISPLAY_ID_PREFIX.SPACE),
      ...body, vendorId: vendor.id, isActive: false, approvalStatus: 'PENDING_REVIEW',
    },
  });
};

export const listLocations = async (userId: string) => {
  const rows = await prisma.parkingLocation.findMany({
    where: { vendor: { userId } },
    include: {
      slots: true,
      images: true,
      amenities: { include: { amenity: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  // Surface pending-edit state so the vendor UI can show an "Awaiting review"
  // banner (and a "Changes rejected" one with the admin's note).
  const items = rows.map((loc) => {
    const pendingEdits = parsePendingEdits(loc.pendingData as string | null);
    return {
      ...loc,
      pendingEdits,
      hasPendingEdits: pendingEdits.length > 0,
    };
  });
  return { items };
};

/** Vendor dismisses the "Changes rejected" banner after reading the note. */
export const dismissLocationEditRejection = async (userId: string, locationId: string) => {
  await ensureOwnLocation(userId, locationId);
  return prisma.parkingLocation.update({
    where: { id: locationId },
    data: { lastEditRejectionNote: null, lastEditRejectedAt: null },
  });
};

export const deleteLocation = async (userId: string, locationId: string) => {
  const loc = await ensureOwnLocation(userId, locationId);
  if (loc.approvalStatus === 'APPROVED') {
    throw BadRequest('Approved spaces cannot be deleted. You can deactivate them instead.');
  }

  // Clean up images from R2
  const images = await prisma.locationImage.findMany({ where: { locationId: loc.id } });
  await Promise.all(images.map((img) => deleteImageByUrl(img.url)));

  // Delete any bookings tied to slots in this location first (Booking.slot has no cascade in DB).
  // Payment rows are cleaned up automatically via Payment→Booking cascade.
  const slots = await prisma.slot.findMany({ where: { locationId: loc.id }, select: { id: true } });
  const slotIds = slots.map((s) => s.id);
  if (slotIds.length > 0) {
    await prisma.booking.deleteMany({ where: { slotId: { in: slotIds } } });
  }

  // Now cascade-delete the location (cascades to Slot, LocationImage, ParkingLocationAmenity)
  await prisma.parkingLocation.delete({ where: { id: loc.id } });
};

export const updateLocation = async (userId: string, locationId: string, body: LocationInput) => {
  const loc = await ensureOwnLocation(userId, locationId);
  let data: Record<string, unknown>;
  if (loc.approvalStatus === 'APPROVED') {
    // Space is live — queue the edit for admin review WITHOUT overwriting live
    // fields. Append it to the list of pending requests so multiple un-approved
    // edits accumulate (the admin sees every submission, not just the latest).
    const requests = parsePendingEdits(loc.pendingData as string | null);
    const baseline = requests.length
      ? requests[requests.length - 1].data
      : (loc as unknown as Record<string, unknown>);
    if (!editChangesAnything(baseline, body as Record<string, unknown>)) {
      // Nothing actually changed vs the latest submitted state — no-op.
      return prisma.parkingLocation.findUniqueOrThrow({ where: { id: locationId } });
    }
    requests.push({ data: body as Record<string, unknown>, submittedAt: new Date().toISOString() });
    data = { pendingData: JSON.stringify(requests) };
  } else {
    // PENDING_REVIEW or REJECTED — update directly and resubmit for review
    data = { ...body, approvalStatus: 'PENDING_REVIEW', approvalNote: null };
  }
  return prisma.parkingLocation.update({ where: { id: locationId }, data });
};

export const toggleLocationStatus = async (userId: string, locationId: string, isActive: boolean) => {
  const loc = await ensureOwnLocation(userId, locationId);
  if (loc.approvalStatus !== 'APPROVED') throw BadRequest('Only approved spaces can be toggled');
  return prisma.parkingLocation.update({
    where: { id: locationId },
    data: { isActive },
  });
};

// ── Slots ─────────────────────────────────────────────────────────────────
export const createSlot = async (userId: string, locationId: string, body: SlotInput) => {
  await ensureOwnLocation(userId, locationId);
  const code = body.code?.trim() || (await nextSlotCode(locationId));
  return prisma.slot.create({ data: {
    displayId: await nextDisplayId(DISPLAY_ID_PREFIX.SLOT),
    ...body, code, locationId,
  } });
};

export const updateSlot = async (userId: string, slotId: string, body: SlotUpdateInput) => {
  const slot = await ensureOwnSlot(userId, slotId);
  // `dailyPrice` column is non-null in the DB. Clearing it from the UI (null)
  // is treated as "0" — display paths hide zero prices.
  const { dailyPrice, ...rest } = body;
  const data = dailyPrice === undefined
    ? rest
    : { ...rest, dailyPrice: dailyPrice ?? 0 };
  return prisma.slot.update({ where: { id: slot.id }, data });
};

export const updateSlotStatus = async (userId: string, slotId: string, status: unknown) => {
  const slot = await ensureOwnSlot(userId, slotId);
  return prisma.slot.update({
    where: { id: slot.id },
    data: { status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE' },
  });
};

export const getSlotBookings = async (userId: string, slotId: string) => {
  const owned = await ensureOwnSlot(userId, slotId);

  const slot = await prisma.slot.findUnique({
    where: { id: owned.id },
    include: {
      location: { select: { id: true, name: true, city: true, state: true } },
    },
  });

  const bookings = await prisma.booking.findMany({
    where: { slotId: owned.id },
    include: {
      user:     { select: { fullName: true, email: true, phone: true } },
      payments: { select: { id: true, status: true, amount: true, provider: true, createdAt: true } },
    },
    orderBy: { startAt: 'desc' },
  });

  const revenueBookings = bookings.filter((b) => ['CONFIRMED', 'COMPLETED'].includes(b.status));
  return {
    slot,
    bookings,
    stats: {
      total:     bookings.length,
      confirmed: revenueBookings.length,
      cancelled: bookings.filter((b) => b.status === 'CANCELLED').length,
      revenue:   revenueBookings.reduce((sum, b) => sum + Number(b.totalAmount), 0),
    },
  };
};

// ── Images ────────────────────────────────────────────────────────────────
export const addLocationImages = async (
  userId: string,
  locationId: string,
  files: Express.Multer.File[],
) => {
  await ensureOwnLocation(userId, locationId);
  if (!files.length) throw BadRequest('No files uploaded');

  const existing = await prisma.locationImage.count({ where: { locationId } });
  const created = await Promise.all(
    files.map(async (f, i) => {
      const img = await storeImageBuffer(f.buffer);
      return prisma.locationImage.create({
        data: {
          locationId,
          url: img.url,
          width: img.width,
          height: img.height,
          sortOrder: existing + i,
        },
      });
    }),
  );
  return { items: created };
};

export const deleteLocationImage = async (userId: string, locationId: string, imageId: string) => {
  await ensureOwnLocation(userId, locationId);
  const image = await prisma.locationImage.findFirst({
    where: { id: imageId, locationId },
  });
  if (!image) throw NotFound('Image not found');
  await prisma.locationImage.delete({ where: { id: image.id } });
  await deleteImageByUrl(image.url);
};

// ── Amenities ───────────────────────────────────────────────────────────────
export const listAmenities = async () => {
  const items = await prisma.amenity.findMany({ orderBy: { name: 'asc' } });
  return { items };
};

export const setLocationAmenities = async (
  userId: string,
  locationId: string,
  amenityIds: string[],
) => {
  await ensureOwnLocation(userId, locationId);
  // Replace all: delete existing then insert new
  await prisma.parkingLocationAmenity.deleteMany({ where: { locationId } });
  if (amenityIds.length > 0) {
    await prisma.parkingLocationAmenity.createMany({
      data: amenityIds.map((amenityId) => ({ locationId, amenityId })),
      skipDuplicates: true,
    });
  }
  return prisma.parkingLocation.findUnique({
    where: { id: locationId },
    include: { amenities: { include: { amenity: true } } },
  });
};

// ── Bookings & commission ─────────────────────────────────────────────────
// Only what the bookings table shows: no full location rows repeated per booking.
const vendorBookingInclude = {
  slot: { select: { id: true, code: true, hourlyPrice: true, monthlyPrice: true, location: { select: { name: true } } } },
  user: { select: { fullName: true, email: true } },
} as const;

/**
 * Vendor bookings, paged on the server.
 * `plan` narrows the rows (ALL | HOURLY | MONTHLY); the headline stats always
 * cover all of the vendor's bookings and are computed by the database
 * (counts + sums), so no request ever loads the vendor's whole history.
 */
export const listBookings = async (userId: string, q: { page?: unknown; pageSize?: unknown; plan?: unknown } = {}) => {
  const { page, pageSize, skip, take } = readPage(q, 15);
  const mine: Prisma.BookingWhereInput = { slot: { location: { vendor: { userId } } } };
  const plan = String(q.plan ?? 'ALL').toUpperCase();
  const where: Prisma.BookingWhereInput =
    plan === 'MONTHLY' ? { ...mine, bookingType: 'MONTHLY' }
    : plan === 'HOURLY' ? { ...mine, bookingType: { not: 'MONTHLY' } }
    : mine;

  const revenueStatuses: Prisma.BookingWhereInput = { status: { in: ['CONFIRMED', 'COMPLETED'] } };
  const now = new Date();

  // "Today" in India time, whatever timezone the server runs in.
  const IST_MS = 5.5 * 60 * 60 * 1000;
  const istMidnight = Math.floor((now.getTime() + IST_MS) / 86_400_000) * 86_400_000 - IST_MS;
  const today = { gte: new Date(istMidnight), lte: new Date(istMidnight + 86_400_000 - 1) };
  const [items, total, all, monthly, activeMonthly, revenue, monthlyRevenue, confirmedRevenue, todayRows, reserved] = await Promise.all([
    prisma.booking.findMany({ where, include: vendorBookingInclude, orderBy: { createdAt: 'desc' }, skip, take }),
    prisma.booking.count({ where }),
    prisma.booking.count({ where: mine }),
    prisma.booking.count({ where: { ...mine, bookingType: 'MONTHLY' } }),
    prisma.booking.count({
      where: { ...mine, ...revenueStatuses, bookingType: 'MONTHLY', startAt: { lte: now }, endAt: { gte: now } },
    }),
    prisma.booking.aggregate({ where: { ...mine, ...revenueStatuses }, _sum: { totalAmount: true } }),
    prisma.booking.aggregate({ where: { ...mine, ...revenueStatuses, bookingType: 'MONTHLY' }, _sum: { totalAmount: true } }),
    // Dashboard numbers
    prisma.booking.aggregate({ where: { ...mine, status: 'CONFIRMED' }, _sum: { totalAmount: true }, _count: { _all: true } }),
    prisma.booking.findMany({
      where: { ...mine, createdAt: { gte: today.gte, lte: today.lte } },
      select: { status: true, totalAmount: true },
    }),
    // Slots occupied right now (bounded by the vendor's slot count).
    prisma.booking.findMany({
      where: { ...mine, status: 'CONFIRMED', startAt: { lte: now }, endAt: { gte: now } },
      select: { slotId: true },
      distinct: ['slotId'],
    }),
  ]);

  return {
    items,
    ...pageMeta(total, page, pageSize),
    stats: {
      total:          all,
      monthly,
      hourly:         all - monthly,
      activeMonthly,
      totalRevenue:   Number(revenue._sum.totalAmount ?? 0),
      monthlyRevenue: Number(monthlyRevenue._sum.totalAmount ?? 0),
      confirmedRevenue: Number(confirmedRevenue._sum.totalAmount ?? 0),
      confirmedCount: confirmedRevenue._count._all,
      todayCount:     todayRows.length,
      todayRevenue:   todayRows.filter((b) => b.status === 'CONFIRMED').reduce((sum, b) => sum + Number(b.totalAmount), 0),
      reservedSlotIds: reserved.map((r) => r.slotId),
    },
  };
};

export const commissionSummary = (userId: string, period?: string, from?: string, to?: string) =>
  cachedRead(
    `commission:vendor:${userId}:${period}:${from}:${to}`,
    () => runCommissionSummary(userId, period, from, to),
    30_000,
  );

const runCommissionSummary = async (
  userId: string,
  period?: string,
  from?: string,
  to?: string,
) => {
  const range = resolveDateRange(period, from, to);
  const due = await prisma.booking.findMany({
    where: {
      status: { in: ['CONFIRMED', 'COMPLETED'] },
      slot:   { location: { vendor: { userId } } },
      ...(range ? { createdAt: range } : {}),
    },
    select: {
      commissionAmount: true,
      commissionStatus: true,
      totalAmount: true,
      slot: { select: { location: { select: { id: true, name: true } } } },
    },
  });

  const totalCommission = due.reduce((s, b) => s + Number(b.commissionAmount), 0);
  const paidCommission  = due.filter((b) => b.commissionStatus === 'PAID')
    .reduce((s, b) => s + Number(b.commissionAmount), 0);

  // Per-space breakdown
  const bySpace = new Map<string, { id: string; name: string; total: number; paid: number; bookings: number }>();
  for (const b of due) {
    const loc = b.slot?.location;
    if (!loc) continue;
    const row = bySpace.get(loc.id) ?? { id: loc.id, name: loc.name, total: 0, paid: 0, bookings: 0 };
    row.total    += Number(b.commissionAmount);
    row.bookings += 1;
    if (b.commissionStatus === 'PAID') row.paid += Number(b.commissionAmount);
    bySpace.set(loc.id, row);
  }

  return {
    rate: await getCommissionRate(),
    totalCommission,
    paidCommission,
    pendingCommission: totalCommission - paidCommission,
    bookings: due.length,
    spaces: [...bySpace.values()].map((s) => ({ ...s, pending: s.total - s.paid })),
  };
};

export const createDirectBooking = async (userId: string, input: DirectBookingInput) => {
  const {
    slotId, guestName, guestEmail, guestPhone, guestVehicleNumber, guestVehicleModel,
    bookingType, startAt, endAt, totalAmount,
  } = input;
  const email = guestEmail.trim().toLowerCase();
  const commissionRate = await getCommissionRate();

  return prisma.$transaction(async (tx) => {
    // Lock slot row and verify ownership
    await tx.$queryRawUnsafe('SELECT id FROM Slot WHERE id = ? FOR UPDATE', slotId);

    const slot = await tx.slot.findUnique({
      where: { id: slotId },
      include: { location: { include: { vendor: true } } },
    });
    if (!slot || slot.status !== 'ACTIVE') throw BadRequest('Slot is not available');
    if (slot.location.vendor.userId !== userId) throw Forbidden('Not your slot');

    // Compute amount + effective window using the shared calculator.
    let calc;
    try {
      calc = calculateBookingAmount({
        bookingType,
        hourlyPrice:  Number(slot.hourlyPrice),
        monthlyPrice: slot.monthlyPrice != null ? Number(slot.monthlyPrice) : null,
        startAt,
        endAt,
      });
    } catch (e: any) {
      throw BadRequest(e?.message ?? 'Could not calculate booking amount');
    }

    const overlap = await tx.booking.findFirst({
      where: {
        slotId,
        status: { in: ['PENDING_PAYMENT', 'CONFIRMED'] },
        startAt: { lt: calc.endAt },
        endAt:   { gt: calc.startAt },
      },
    });
    if (overlap) throw Conflict('Slot already booked for this time window');

    const finalAmount = totalAmount ?? calc.amount;

    // Store the guest email on the booking. If a customer account already uses
    // this email, link it now; otherwise leave it unlinked — it gets claimed when
    // a customer signs up / logs in with this email (see claimDirectBookings).
    // We never auto-create an account here, so the customer just registers normally.
    const existing = await tx.user.findUnique({ where: { email }, select: { id: true } });

    const { nanoid } = await import('nanoid');
    return tx.booking.create({
      data: {
        displayId: await nextDisplayId(DISPLAY_ID_PREFIX.BOOKING, tx),
        reference: `DB-${nanoid(10).toUpperCase()}`,
        slotId,
        userId: existing?.id ?? null,
        isDirectBooking: true,
        guestName,
        guestEmail: email,
        guestPhone: guestPhone ?? null,
        guestVehicleNumber: guestVehicleNumber ?? null,
        guestVehicleModel:  guestVehicleModel  ?? null,
        bookingType,
        startAt: calc.startAt,
        endAt:   calc.endAt,
        totalAmount: finalAmount,
        commissionRate,
        commissionAmount: commissionFor(finalAmount, commissionRate),
        status: 'CONFIRMED',
      } as any,
    });
  });
};

export const editGuestBooking = async (
  userId: string,
  bookingId: string,
  body: EditGuestInput,
) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { slot: { include: { location: { include: { vendor: true } } } } },
  });
  if (!booking) throw NotFound('Booking not found');
  if (!booking.isDirectBooking) throw BadRequest('Only direct bookings can be edited');
  if (booking.slot.location.vendor.userId !== userId) {
    throw Forbidden('You do not have access to this booking');
  }

  const { startAt, endAt, bookingType, guestEmail, ...guestFields } = body;

  // If the email is being corrected, normalize it and re-link the booking to an
  // account with that email (or leave it unlinked to be claimed on signup).
  let emailUpdate: { guestEmail: string; userId: string | null } | null = null;
  if (guestEmail !== undefined) {
    const email = guestEmail.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    emailUpdate = { guestEmail: email, userId: existing?.id ?? null };
  }

  // Did anything pricing-relevant change?
  const typeChanged  = bookingType && bookingType !== (booking as any).bookingType;
  const datesChanged = !!(startAt || endAt);
  const needsRecalc  = typeChanged || datesChanged;

  let recalc: ReturnType<typeof calculateBookingAmount> | null = null;
  if (needsRecalc) {
    const effectiveType  = (bookingType ?? (booking as any).bookingType ?? 'HOURLY') as 'HOURLY' | 'MONTHLY';
    const effectiveStart = startAt ? new Date(startAt) : booking.startAt;
    const effectiveEnd   = effectiveType === 'MONTHLY'
      ? null
      : (endAt ? new Date(endAt) : booking.endAt);

    try {
      recalc = calculateBookingAmount({
        bookingType:  effectiveType,
        hourlyPrice:  Number(booking.slot.hourlyPrice),
        monthlyPrice: booking.slot.monthlyPrice != null ? Number(booking.slot.monthlyPrice) : null,
        startAt:      effectiveStart,
        endAt:        effectiveEnd,
      });
    } catch (e: any) {
      throw BadRequest(e?.message ?? 'Could not recalculate booking amount');
    }
  }

  return prisma.booking.update({
    where: { id: bookingId },
    data: {
      ...guestFields,
      ...(emailUpdate ?? {}),
      ...(bookingType ? { bookingType } : {}),
      ...(recalc ? {
        startAt:          recalc.startAt,
        endAt:            recalc.endAt,
        totalAmount:      recalc.amount,
        commissionAmount: Math.round(recalc.amount * Number(booking.commissionRate)) / 100,
      } : {}),
    },
  });
};

export const cancelBooking = async (userId: string, bookingId: string, reason?: string) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { slot: { include: { location: { include: { vendor: true } } } } },
  });
  if (!booking) throw BadRequest('Booking not found');

  // Ownership check — booking must belong to this vendor's slot
  if (booking.slot.location.vendor.userId !== userId) {
    throw Forbidden('You do not have access to this booking');
  }

  if (!['CONFIRMED', 'PENDING_PAYMENT'].includes(booking.status)) {
    throw BadRequest('Only confirmed or pending bookings can be cancelled');
  }

  return prisma.booking.update({
    where: { id: bookingId },
    data: {
      status: 'CANCELLED',
      cancelReason: reason ?? null,
    },
  });
};

/**
 * Lists the current user's listing-request history for the vendor panel's
 * "My requests" page. Includes new-shape fields (space name, slot groups,
 * photos, amenities) so the panel can render a rich status card.
 */
export const listMyLeads = async (userId: string) => {
  const [items, vendorRow, userKycRow] = await Promise.all([
    prisma.vendorLead.findMany({
      where: { userId, leadType: 'PARKING' },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, status: true, createdAt: true, reviewedAt: true,
        businessName: true, businessPhone: true, businessAddress: true,
        spaceName: true, city: true, state: true, pincode: true, district: true,
        addressLine: true, area: true, landmark: true, description: true,
        mapsUrl: true, latitude: true, longitude: true,
        photos: true, slotGroups: true, amenityIds: true,
        notes: true, slotsApprox: true,
        rejectionNote: true,
        aadharNumber: true, aadharDocUrl: true,
      },
    }),
    // VendorKyc for approved vendors — preferred source of truth.
    prisma.vendor.findUnique({
      where: { userId },
      select: { kyc: { select: { status: true, verifiedAt: true } } },
    }),
    // UserKyc fallback for lead-only users.
    prisma.userKyc.findUnique({ where: { userId }, select: { verifiedAt: true } }),
  ]);
  // Pick VendorKyc if the user is an approved vendor, else UserKyc.
  const kycVerifiedAt = (vendorRow?.kyc?.status === 'VERIFIED' ? vendorRow.kyc.verifiedAt : null)
    ?? userKycRow?.verifiedAt ?? null;
  return { items: items.map((it) => ({ ...it, kycVerifiedAt })) };
};

/**
 * Fetch a single lead by id for the signed-in user. Used by the vendor panel
 * to prefill the edit form for a rejected lead. Throws NotFound if the lead
 * doesn't belong to this user.
 */
export const getMyLead = async (userId: string, leadId: string) => {
  const lead = await prisma.vendorLead.findFirst({
    where: { id: leadId, userId, leadType: 'PARKING' },
  });
  if (!lead) throw NotFound('Request not found');
  return lead;
};

/**
 * Vendor edits one of their own leads and resubmits. Allowed on PENDING and
 * REJECTED leads (both are pre-approval states):
 *   - REJECTED → flips back to PENDING with the new payload so admin can
 *     review the fix. Clears the old rejectionNote + review metadata.
 *   - PENDING  → updates the payload in place, no status change. Lets a
 *     vendor correct a typo they noticed before the admin got to it.
 *   - APPROVED → blocked; the live listing is managed from Parking Spaces
 *     instead, so an edit here would silently diverge from the live data.
 *
 * Payload shape matches initial submission (util.schema.ts leadSchema),
 * minus owner identity which is kept server-side.
 */
export const resubmitMyLead = async (
  userId: string,
  leadId: string,
  data: Record<string, unknown>,
) => {
  const existing = await prisma.vendorLead.findFirst({
    where: { id: leadId, userId, leadType: 'PARKING' },
    select: { id: true, status: true },
  });
  if (!existing) throw NotFound('Request not found');
  if (existing.status === 'APPROVED') {
    throw BadRequest('This request has already been approved. Manage your live listing from Parking Spaces.');
  }

  return prisma.vendorLead.update({
    where: { id: leadId },
    data: {
      // Resubmission content
      businessName:    data.businessName    as string | undefined,
      businessPhone:   (data.businessPhone   as string | undefined) ?? null,
      businessAddress: (data.businessAddress as string | undefined) ?? null,
      city:            (data.city            as string)             ?? undefined,
      pincode:         (data.pincode         as string | undefined) ?? null,
      state:           (data.state           as string | undefined) ?? null,
      district:        (data.district        as string | undefined) ?? null,
      area:            (data.area            as string | undefined) ?? null,
      addressLine:     (data.addressLine     as string | undefined) ?? null,
      spaceName:       (data.spaceName       as string | undefined) ?? null,
      landmark:        (data.landmark        as string | undefined) ?? null,
      description:     (data.description     as string | undefined) ?? null,
      mapsUrl:         (data.mapsUrl         as string | undefined) ?? null,
      latitude:        (data.latitude        as number | undefined) ?? null,
      longitude:       (data.longitude       as number | undefined) ?? null,
      photos:          (data.photos          as unknown)            ?? undefined,
      amenityIds:      (data.amenityIds      as unknown)            ?? undefined,
      slotGroups:      (data.slotGroups      as unknown)            ?? undefined,
      notes:           (data.notes           as string | undefined) ?? null,
      // Reset review state
      status:        'PENDING',
      reviewedAt:    null,
      reviewedById:  null,
      rejectionNote: null,
    },
  });
};

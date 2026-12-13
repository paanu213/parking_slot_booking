import type { RequestHandler } from 'express';
import * as service from './util.service.js';
import type { LeadInput } from './util.schema.js';
import { BadRequest, Unauthorized } from '../../lib/http.js';
import { prisma } from '../../lib/prisma.js';
import { storeImageBuffer, storeDocumentBuffer } from '../../lib/images.js';

export const getPincode: RequestHandler = async (req, res, next) => {
  try {
    res.json(await service.lookupPincode(req.params.pincode));
  } catch (e) {
    next(e);
  }
};

export const resolveMapsUrl: RequestHandler = async (req, res, next) => {
  try {
    const url = String((req.query.url as string | undefined) ?? '').slice(0, 500);
    res.json(await service.resolveMapsUrl(url));
  } catch (e) {
    next(e);
  }
};

export const submitVendorLead: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as LeadInput;
    if (body.leadType === 'PARKING' && !req.user) {
      throw Unauthorized('Please sign in to list your space');
    }
    // Guest service leads must still supply owner identity inline — there's
    // no signed-in User row to pull it from.
    if (!req.user && (!body.fullName || !body.email || !body.phone)) {
      throw BadRequest('Full name, email and phone are required');
    }
    const ip = (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ?? req.ip;
    await service.createVendorLead(body, {
      ip,
      userAgent: req.headers['user-agent'] ?? null,
      userId:    req.user?.sub ?? null,
    });
    res.status(201).json({ ok: true });
  } catch (e) {
    next(e);
  }
};

export const listPublicAmenities: RequestHandler = async (_req, res, next) => {
  try {
    const items = await prisma.amenity.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, icon: true, description: true } });
    res.set('Cache-Control', 'public, max-age=300');
    res.json({ items });
  } catch (e) { next(e); }
};

/** Image upload for a "List your space" submission. Signed-in users only. */
export const uploadLeadImage: RequestHandler = async (req, res, next) => {
  try {
    const file = req.file;
    if (!file) throw BadRequest('No file uploaded');
    const stored = await storeImageBuffer(file.buffer);
    res.status(201).json(stored);
  } catch (e) { next(e); }
};

/** Document upload (Aadhaar photo or PDF) for a "List your space" submission. */
export const uploadLeadDocument: RequestHandler = async (req, res, next) => {
  try {
    const file = req.file;
    if (!file) throw BadRequest('No file uploaded');
    const stored = await storeDocumentBuffer(file.buffer, file.mimetype);
    res.status(201).json(stored);
  } catch (e) { next(e); }
};

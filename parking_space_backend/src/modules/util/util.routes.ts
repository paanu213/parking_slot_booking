/**
 * Utility endpoints used by the frontends — small helpers that don't belong to
 * any specific domain (pincode lookup proxy, "List your space" lead capture).
 */
import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { optionalAuth, requireAuth } from '../../middleware/auth.js';
import { imageUpload, docUpload } from '../../middleware/upload.js';
import { leadSchema } from './util.schema.js';
import { getPincode, resolveMapsUrl, submitVendorLead, listPublicAmenities, uploadLeadImage, uploadLeadDocument } from './util.controller.js';
import { getStickerPricePaise } from '../../lib/qrPricing.js';

const r = Router();

// GET /api/util/pincode/:pincode → { city, state, area, places[] }
r.get('/pincode/:pincode', getPincode);

// GET /api/util/resolve-maps?url=... → { lat, lng, resolvedUrl }
// Server-side resolver for Google Maps short links (maps.app.goo.gl/XYZ); the
// browser can't follow those redirects because of CORS.
r.get('/resolve-maps', resolveMapsUrl);

// GET /api/util/qr-pricing → { stickerPricePaise } (current price for new QR sticker orders)
r.get('/qr-pricing', async (_req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json({ stickerPricePaise: await getStickerPricePaise() });
  } catch (e) { next(e); }
});

// POST /api/util/vendor-leads → creates a reviewable VendorLead.
// "List your space" (PARKING) requires a signed-in account; the service-partner
// form (SERVICE) still accepts guests. Enforced in the controller.
r.post('/vendor-leads', optionalAuth, validate(leadSchema), submitVendorLead);

// Public read-only amenity list for the "List your space" form's amenity
// picker. Admin writes live at /admin/amenities.
r.get('/amenities', listPublicAmenities);

// Signed-in uploads for the "List your space" form: space photos (images only,
// up to 10) and the owner's Aadhaar document (image or PDF). The lead stores
// only the URL; the file is kept in R2 with the usual year/month prefix.
r.post('/lead-uploads/image',    requireAuth, imageUpload.single('file'), uploadLeadImage);
r.post('/lead-uploads/document', requireAuth, docUpload.single('file'),   uploadLeadDocument);

export default r;

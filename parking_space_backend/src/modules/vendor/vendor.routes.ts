/**
 * Vendor portal routes — profile, locations, slots, images, amenities,
 * commission summary and direct (walk-in) bookings. All routes require an
 * authenticated VENDOR. Handlers are thin; logic lives in vendor.service.
 */
import { Router } from 'express';
import { requireAuth, requireVendorPortal } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { imageUpload } from '../../middleware/upload.js';
import { resolveDisplayId } from '../../middleware/resolveDisplayId.js';

const asLead    = resolveDisplayId('vendorLead');
const asSpace   = resolveDisplayId('parkingLocation');
const asSlot    = resolveDisplayId('slot', 'slotId');
const asBooking = resolveDisplayId('booking');
import {
  updateProfileSchema,
  aadhaarUploadSchema,
  userKycUpdateSchema,
  locationSchema,
  slotSchema,
  slotUpdateSchema,
  directBookingSchema,
  editGuestSchema,
} from './vendor.schema.js';
import { leadSchema } from '../util/util.schema.js';
import * as ctrl from './vendor.controller.js';

const r = Router();
// Panel entry: authenticated AND the user owns at least one lead or vendor.
// Individual endpoints that need an actual Vendor row (locations, bookings)
// still throw if the user is lead-only; the /my-leads endpoint is handled by
// a separate route file for listing-only visitors.
r.use(requireAuth, requireVendorPortal);

// My listing requests — the lead rows this user has submitted. Works for
// lead-only users (no Vendor yet) and full vendors; both see their history.
r.get('/my-leads', ctrl.listMyLeads);
// Single lead the signed-in user owns, used to prefill the "edit rejected
// request" form on the vendor panel.
r.get('/my-leads/:id', asLead, ctrl.getMyLead);
// Edit + resubmit a REJECTED lead. Flips it back to PENDING with the
// updated payload. Validated with the same shape as initial submission.
r.put('/my-leads/:id', asLead, validate(leadSchema), ctrl.resubmitMyLead);

// Profile
r.get('/me', ctrl.getProfile);
r.put('/me', validate(updateProfileSchema), ctrl.updateProfile);
r.post('/me/profile-edits/withdraw', ctrl.withdrawProfileEdits);
r.post('/me/aadhaar', validate(aadhaarUploadSchema), ctrl.uploadAadhaar);

// User-level KYC (UserKyc table) — works for lead-only users AND full vendors.
// GET returns null when no record exists; PUT upserts and resets verifiedAt.
r.get('/me/kyc', ctrl.getUserKyc);
r.put('/me/kyc', validate(userKycUpdateSchema), ctrl.updateUserKyc);

// Locations CRUD (vendor-scoped)
r.post('/locations', validate(locationSchema), ctrl.createLocation);
r.get('/locations', ctrl.listLocations);
r.delete('/locations/:id', asSpace, ctrl.deleteLocation);
r.put('/locations/:id', asSpace, validate(locationSchema), ctrl.updateLocation);
r.patch('/locations/:id/status', asSpace, ctrl.toggleLocationStatus);
r.post('/locations/:id/dismiss-edit-rejection', asSpace, ctrl.dismissLocationEditRejection);

// Slots
r.post('/locations/:id/slots', asSpace, validate(slotSchema), ctrl.createSlot);
r.patch('/slots/:slotId', asSlot, validate(slotUpdateSchema), ctrl.updateSlot);
r.patch('/slots/:slotId/status', asSlot, ctrl.updateSlotStatus);
r.get('/slots/:slotId/bookings', asSlot, ctrl.getSlotBookings);

// Location images
r.post('/locations/:id/images', asSpace, imageUpload.array('files', 10), ctrl.addLocationImages);
r.delete('/locations/:id/images/:imageId', asSpace, ctrl.deleteLocationImage);

// Amenities
r.get('/amenities', ctrl.listAmenities);
r.put('/locations/:id/amenities', asSpace, ctrl.setLocationAmenities);

// Bookings & commission
r.get('/bookings', ctrl.listBookings);
r.get('/commission/summary', ctrl.commissionSummary);
r.post('/direct-bookings', validate(directBookingSchema), ctrl.createDirectBooking);
r.patch('/bookings/:id/guest', asBooking, validate(editGuestSchema), ctrl.editGuestBooking);
r.patch('/bookings/:id/cancel', asBooking, ctrl.cancelBooking);

export default r;

/**
 * Vendor portal routes — profile, locations, slots, images, amenities,
 * commission summary and direct (walk-in) bookings. All routes require an
 * authenticated VENDOR. Handlers are thin; logic lives in vendor.service.
 */
import { Router } from 'express';
import { requireAuth, requireVendorPortal } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { imageUpload } from '../../middleware/upload.js';
import {
  updateProfileSchema,
  aadhaarUploadSchema,
  locationSchema,
  slotSchema,
  slotUpdateSchema,
  directBookingSchema,
  editGuestSchema,
} from './vendor.schema.js';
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

// Profile
r.get('/me', ctrl.getProfile);
r.put('/me', validate(updateProfileSchema), ctrl.updateProfile);
r.post('/me/profile-edits/withdraw', ctrl.withdrawProfileEdits);
r.post('/me/aadhaar', validate(aadhaarUploadSchema), ctrl.uploadAadhaar);

// Locations CRUD (vendor-scoped)
r.post('/locations', validate(locationSchema), ctrl.createLocation);
r.get('/locations', ctrl.listLocations);
r.delete('/locations/:id', ctrl.deleteLocation);
r.put('/locations/:id', validate(locationSchema), ctrl.updateLocation);
r.patch('/locations/:id/status', ctrl.toggleLocationStatus);

// Slots
r.post('/locations/:id/slots', validate(slotSchema), ctrl.createSlot);
r.patch('/slots/:slotId', validate(slotUpdateSchema), ctrl.updateSlot);
r.patch('/slots/:slotId/status', ctrl.updateSlotStatus);
r.get('/slots/:slotId/bookings', ctrl.getSlotBookings);

// Location images
r.post('/locations/:id/images', imageUpload.array('files', 10), ctrl.addLocationImages);
r.delete('/locations/:id/images/:imageId', ctrl.deleteLocationImage);

// Amenities
r.get('/amenities', ctrl.listAmenities);
r.put('/locations/:id/amenities', ctrl.setLocationAmenities);

// Bookings & commission
r.get('/bookings', ctrl.listBookings);
r.get('/commission/summary', ctrl.commissionSummary);
r.post('/direct-bookings', validate(directBookingSchema), ctrl.createDirectBooking);
r.patch('/bookings/:id/guest', validate(editGuestSchema), ctrl.editGuestBooking);
r.patch('/bookings/:id/cancel', ctrl.cancelBooking);

export default r;

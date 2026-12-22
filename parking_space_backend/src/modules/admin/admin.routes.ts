/**
 * Admin portal routes — dashboard, vendor approval/management, parking-space
 * approval, slots, bookings, payments, customers, amenities, admin-user
 * management and commission settings. Every route requires an authenticated
 * admin (SUPER_ADMIN / ADMIN / SUB_ADMIN); a few are SUPER_ADMIN-only. Handlers
 * are thin; logic lives in admin.service.
 *
 * Route order is preserved exactly — Express matches first-registered-wins, so
 * specific paths (e.g. /customers/guest) sit before parametric ones (/customers/:id).
 */
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { imageUpload } from '../../middleware/upload.js';
import { resolveDisplayId } from '../../middleware/resolveDisplayId.js';

// Short aliases so each route line stays readable.
const asVendor   = resolveDisplayId('vendor');
const asLead     = resolveDisplayId('vendorLead');
const asSpace    = resolveDisplayId('parkingLocation');
const asSlot     = resolveDisplayId('slot');
const asBooking  = resolveDisplayId('booking');
const asUser     = resolveDisplayId('user');
const asQrOrder  = resolveDisplayId('qrOrder');
const asQrBatch  = resolveDisplayId('qrBatch');
import {
  updateVendorSchema,
  vendorLeadStatusSchema,
  editVendorLeadSchema,
  createVendorSchema,
  updateSpaceSchema,
  createLocationSchema,
  adminSlotSchema,
  adminBulkSlotSchema,
  updateSlotSchema,
  refundSchema,
  adminEditGuestSchema,
  updateRegisteredCustomerSchema,
  updateGuestCustomerSchema,
  createAdminSchema,
  commissionRateSchema,
  commissionStatusSchema,
  reassignVehicleSchema,
  callDailyCapSchema,
  callLimitsSchema,
  adminUpdateVehicleSchema,
  adminQrOrderDetailsSchema,
  setVehicleValiditySchema,
  qrVehicleStatusSchema,
  qrVehicleContactSchema,
  blockCallGloballySchema,
  setQrOrderStatusSchema,
  dispatchStickerSchema,
  qrOrderReplacementSchema,
  adminCreateQrOrderSchema,
  qrPricingSchema,
  qrOrderHandoverSchema,
  qrStickerUnbindSchema,
  generateQrBatchSchema,
  updateQrBatchSchema,
  qrStickerDisableSchema,
} from './admin.schema.js';
import * as ctrl from './admin.controller.js';

const r = Router();
r.use(requireAuth, requireRole('SUPER_ADMIN', 'ADMIN', 'SUB_ADMIN'));

// --- Dashboard stats ---
r.get('/stats', ctrl.getStats);

// --- Vendor approval flow ---
r.get('/vendors', ctrl.listVendors);
r.get('/vendors/:id', asVendor, ctrl.getVendor);
r.get('/vendors/:id/commission', asVendor, ctrl.getVendorCommission);
r.post('/vendors/:id/approve', asVendor, ctrl.approveVendor);
r.post('/vendors/:id/reject', asVendor, ctrl.rejectVendor);
r.patch('/vendors/:id/status', asVendor, ctrl.setVendorStatus);
r.patch('/vendors/:id', asVendor, validate(updateVendorSchema), ctrl.updateVendor);
r.post('/vendors/:id/aadhaar/approve', asVendor, ctrl.approveAadhaar);
r.post('/vendors/:id/aadhaar/reject', asVendor, ctrl.rejectAadhaar);

// --- Vendor leads ("List your space" submissions from the customer site) ---
r.get('/vendor-leads', ctrl.listVendorLeads);
r.patch('/vendor-leads/:id', asLead, validate(vendorLeadStatusSchema), ctrl.updateVendorLead);
// Admin fixes minor issues in a lead before approving (typos, pricing, address,
// KYC, etc.). Approved leads are locked — see service for the rationale.
r.put('/vendor-leads/:id/edit', asLead, validate(editVendorLeadSchema), ctrl.editVendorLead);

// --- Create vendor (admin action) ---
r.post('/vendors', validate(createVendorSchema), ctrl.createVendor);

// --- Vendor profile edit approval (vendor-submitted pending edits) ---
r.post('/vendors/:id/approve-profile', asVendor, ctrl.approveVendorProfile);
r.post('/vendors/:id/reject-profile', asVendor, ctrl.rejectVendorProfile);

// --- Parking space approval flow ---
r.get('/spaces/:id', asSpace, ctrl.getSpace);
r.get('/spaces/:id/details', asSpace, ctrl.getSpaceDetails);
r.get('/spaces', ctrl.listSpaces);
r.post('/spaces/:id/approve', asSpace, ctrl.approveSpace);
r.post('/spaces/:id/reject', asSpace, ctrl.rejectSpace);
r.post('/spaces/:id/reject-edits', asSpace, ctrl.rejectSpaceEdits);
r.patch('/spaces/:id', asSpace, validate(updateSpaceSchema), ctrl.updateSpace);

// --- Admin: create a parking space for any approved vendor (auto-approved) ---
r.post('/locations', validate(createLocationSchema), ctrl.createLocation);

// --- Admin location images ---
r.post('/locations/:id/images', asSpace, imageUpload.array('files', 10), ctrl.addLocationImages);
r.delete('/locations/:id/images/:imageId', asSpace, ctrl.deleteLocationImage);

// --- Admin amenities for a location ---
r.put('/locations/:id/amenities', asSpace, ctrl.setLocationAmenities);

// --- Admin slot management ---
r.post('/locations/:id/slots', asSpace, validate(adminSlotSchema), ctrl.createSlot);
r.post('/locations/:id/slots/bulk', asSpace, validate(adminBulkSlotSchema), ctrl.createBulkSlots);
r.delete('/slots/:id', asSlot, ctrl.deleteSlot);

// --- Locations & slots (any vendor's) ---
r.patch('/locations/:id/status', asSpace, ctrl.setLocationStatus);
r.patch('/slots/:id/status', asSlot, ctrl.setSlotStatus);
r.patch('/slots/:id', asSlot, validate(updateSlotSchema), ctrl.updateSlot);
r.get('/slots/:id/bookings', asSlot, ctrl.getSlotBookings);

// --- Bookings & payments overview ---
r.get('/bookings', ctrl.listBookings);
r.get('/payments', ctrl.listPayments);
r.patch('/bookings/:id/payment-method', asBooking, ctrl.setBookingPaymentMethod);
r.post('/bookings/:id/refund', asBooking, validate(refundSchema), ctrl.refundBooking);
r.patch('/bookings/:id/guest', asBooking, validate(adminEditGuestSchema), ctrl.editBookingGuest);
r.patch('/bookings/:id/cancel', asBooking, ctrl.cancelBooking);

// --- Customer list & details ---
// NOTE: literal /customers/guest* paths MUST be registered before the parametric
// /customers/:id routes, otherwise Express matches `guest` as an :id and shadows them.
r.get('/customers', ctrl.listCustomers);
r.get('/customers/guest/:phone', ctrl.getGuestCustomer);
r.patch('/customers/guest', validate(updateGuestCustomerSchema), ctrl.updateGuestCustomer);
r.get('/customers/:id', asUser, ctrl.getCustomer);
r.patch('/customers/:id', asUser, validate(updateRegisteredCustomerSchema), ctrl.updateRegisteredCustomer);
r.patch('/customers/:id/status', asUser, ctrl.toggleCustomerStatus);

// --- Amenities master list (admin-managed) ---
r.get('/amenities', ctrl.listAmenities);
r.post('/amenities', ctrl.createAmenity);
r.patch('/amenities/:id', ctrl.updateAmenity);
r.delete('/amenities/:id', ctrl.deleteAmenity);

// --- Admin / Sub-Admin management ---
r.get('/admins', ctrl.listAdmins);
r.post('/admins', requireRole('SUPER_ADMIN'), validate(createAdminSchema), ctrl.createAdmin);
r.patch('/admins/:id/status', asUser, requireRole('SUPER_ADMIN'), ctrl.setAdminStatus);
r.delete('/admins/:id', asUser, requireRole('SUPER_ADMIN'), ctrl.deleteAdmin);

// --- Commission settings ---
r.get('/settings/commission', ctrl.getCommissionSetting);
r.patch('/settings/commission', validate(commissionRateSchema), ctrl.updateCommissionSetting);
r.patch('/bookings/:id/commission', asBooking, validate(commissionStatusSchema), ctrl.setBookingCommissionStatus);
r.get('/commission/summary', ctrl.commissionSummary);
r.get('/commission/by-vendor', ctrl.commissionByVendor);
r.get('/commission/bookings', ctrl.commissionBookings);

// --- QR Calling: registrations, disputes, call log/abuse, spend ---
// NOTE: literal /qr/vehicles/... and /qr/calls/... paths before /qr/vehicles/:id.
r.get('/qr/overview', ctrl.qrOverview);
r.get('/qr/vehicles', ctrl.listQrVehicles);
r.get('/qr/vehicles/:id', ctrl.getQrVehicle);
r.patch('/qr/vehicles/:id', validate(adminUpdateVehicleSchema), ctrl.adminUpdateQrVehicle);
r.get('/qr/vehicles/:id/history', ctrl.getQrVehicleHistory);
r.post('/qr/vehicles/:id/reassign', validate(reassignVehicleSchema), ctrl.reassignQrVehicle);
r.patch('/qr/vehicles/:id/validity', validate(setVehicleValiditySchema), ctrl.setVehicleValidity);
r.patch('/qr/vehicles/:id/status', validate(qrVehicleStatusSchema), ctrl.setQrVehicleStatus);
r.patch('/qr/vehicles/:id/contact', validate(qrVehicleContactSchema), ctrl.updateQrVehicleContact);
r.get('/qr/settings/daily-cap', ctrl.getCallDailyCapSetting);
r.patch('/qr/settings/daily-cap', validate(callDailyCapSchema), ctrl.updateCallDailyCapSetting);
r.get('/qr/filter-options', ctrl.getQrFilterOptions);
r.get('/qr/diagnostics/exotel', ctrl.exotelDiagnostics);
r.get('/qr/settings/pricing', ctrl.getQrPricingSetting);
r.patch('/qr/settings/pricing', validate(qrPricingSchema), ctrl.updateQrPricingSetting);
r.get('/qr/settings/call-limits', ctrl.getCallLimitsSetting);
r.patch('/qr/settings/call-limits', validate(callLimitsSchema), ctrl.updateCallLimitsSetting);
r.get('/qr/calls', ctrl.listQrCalls);
r.post('/qr/calls/:id/block', validate(blockCallGloballySchema), ctrl.blockQrCallGlobally);
r.get('/qr/calls/:id/reveal', ctrl.revealQrCallerNumber);
r.get('/qr/blocked', ctrl.listQrBlockedNumbers);
r.delete('/qr/blocked/:id', ctrl.unblockQrNumber);
r.get('/qr/orders', ctrl.listQrOrders);
r.post('/qr/orders', validate(adminCreateQrOrderSchema), ctrl.adminCreateQrOrder);
r.get('/qr/customers/lookup', ctrl.lookupQrCustomer);
r.get('/qr/orders/:id/events', asQrOrder, ctrl.listQrOrderEvents);
r.patch('/qr/orders/:id/details', asQrOrder, validate(adminQrOrderDetailsSchema), ctrl.adminUpdateQrOrderDetails);
r.patch('/qr/orders/:id/status', asQrOrder, validate(setQrOrderStatusSchema), ctrl.setQrOrderStatus);
r.post('/qr/orders/:id/refund', asQrOrder, validate(refundSchema), ctrl.refundQrOrder);
r.patch('/qr/orders/:id/dispatch-sticker', asQrOrder, validate(dispatchStickerSchema), ctrl.dispatchQrOrderSticker);
r.get('/qr/orders/:id/sticker-pdf', asQrOrder, ctrl.getQrOrderStickerPdf);
r.post('/qr/orders/:id/replacement', asQrOrder, validate(qrOrderReplacementSchema), ctrl.sendQrOrderReplacement);
r.post('/qr/orders/:id/handover', asQrOrder, validate(qrOrderHandoverSchema), ctrl.handoverQrOrder);
r.get('/qr/payments', ctrl.listQrPayments);

// --- QR sticker batches (print runs) + individual sticker lifecycle ---
r.get('/qr/batches', ctrl.listQrBatches);
r.post('/qr/batches', validate(generateQrBatchSchema), ctrl.generateQrBatch);
r.get('/qr/batches/:id/export', asQrBatch, ctrl.exportQrBatch);
r.get('/qr/batches/:id/sticker-pdf', asQrBatch, ctrl.generateStickerPdf);
r.get('/qr/batches/:id/tokens', asQrBatch, ctrl.listQrBatchTokens);
r.patch('/qr/batches/:id', asQrBatch, validate(updateQrBatchSchema), ctrl.updateQrBatch);
r.get('/qr/stickers', ctrl.listQrStickers);
r.post('/qr/stickers/:id/unbind', validate(qrStickerUnbindSchema), ctrl.unbindQrSticker);
r.patch('/qr/stickers/:id/disable', validate(qrStickerDisableSchema), ctrl.setQrStickerDisabled);

// --- Audit log — every admin action across the app writes a row here ---
r.get('/audit-logs', ctrl.listAuditLogs);
r.get('/audit-logs/entities', ctrl.listAuditLogEntities);
r.post('/direct-bookings', ctrl.adminCreateDirectBooking);

export default r;

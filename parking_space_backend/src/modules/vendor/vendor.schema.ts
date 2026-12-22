import { z } from 'zod';

// User-level fields that live on the User model (not Vendor)
export const USER_FIELDS = ['fullName', 'phone', 'email'] as const;
export type UserField = typeof USER_FIELDS[number];

export const updateProfileSchema = z.object({
  // Owner / User fields
  fullName:     z.string().min(2).max(120).optional(),
  phone:        z.string().max(20).optional(),
  email:        z.string().email().optional(),
  // Vendor fields
  businessName: z.string().min(2).max(120).optional(),
  contactPhone: z.string().min(7).max(20).optional(),
  address:      z.string().min(3).max(255).optional(),
  aadharNumber: z.string().max(20).nullish(),
  aadharDocUrl: z.union([z.string().url(), z.literal('')]).nullish(),
}).partial();

export const aadhaarUploadSchema = z.object({
  aadharNumber: z.string().max(20).optional(),
  aadharDocUrl: z.string().url(),
});

/**
 * User-level KYC (UserKyc table) — works for lead-only users too, since
 * KYC is attached to User, not Vendor. Both fields are optional so the
 * user can submit a number first and a doc later (or vice-versa).
 */
export const userKycUpdateSchema = z.object({
  aadharNumber: z.string().trim().max(20).optional(),
  aadharDocUrl: z.union([z.string().url(), z.literal('')]).optional(),
});

export const locationSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(2000).nullish(),
  addressLine: z.string().min(3).max(255),
  landmark: z.string().trim().max(160).nullish(),
  district: z.string().trim().max(80).nullish(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().trim().min(3).max(12),
  area: z.string().trim().max(100).nullish(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const slotSchema = z.object({
  // Optional — auto-generated server-side (`S01`, `S02`, …) when the UI omits it.
  code: z.string().min(1).max(32).optional(),
  vehicleType: z.string().default('FOUR_WHEELER'),
  hourlyPrice: z.number().nonnegative(),
  // Daily tariff. Defaults to 0 when omitted; the vendor UI now collects it.
  dailyPrice: z.number().nonnegative().default(0),
  monthlyPrice: z.number().nonnegative().nullish(),
});

export const slotUpdateSchema = z.object({
  code: z.string().min(1).max(32).optional(),
  vehicleType: z.string().optional(),
  hourlyPrice: z.number().nonnegative().optional(),
  dailyPrice: z.number().nonnegative().nullable().optional(),
  monthlyPrice: z.number().nonnegative().nullish(),
});

// Direct / offline booking created by vendor on behalf of a walk-in customer
// Supports HOURLY (custom date range) or MONTHLY (30-day pass from startAt).
export const directBookingSchema = z
  .object({
    slotId: z.string().min(1),
    guestName: z.string().min(2).max(100),
    // Email is the mandatory identity — the booking is linked to the customer
    // account with this email (created if needed) so the walk-in sees it on login.
    guestEmail: z.string().email(),
    guestPhone: z.string().min(7).max(20).optional(),
    guestVehicleNumber: z.string().max(20).optional(),
    guestVehicleModel: z.string().max(80).optional(),
    bookingType: z.enum(['HOURLY', 'MONTHLY']).default('HOURLY'),
    startAt: z.coerce.date(),
    endAt: z.coerce.date().optional(), // required for HOURLY; ignored for MONTHLY
    totalAmount: z.number().positive().optional(), // override; auto-calculated if omitted
  })
  .refine(
    (d) => d.bookingType === 'MONTHLY' || (d.endAt && d.endAt > d.startAt),
    { message: 'endAt must be after startAt for hourly bookings' },
  );

export const editGuestSchema = z.object({
  guestName:          z.string().min(2).max(100).optional(),
  guestEmail:         z.string().email().optional(),
  guestPhone:         z.string().min(7).max(20).optional(),
  guestVehicleNumber: z.string().max(20).optional(),
  guestVehicleModel:  z.string().max(80).optional(),
  bookingType:        z.enum(['HOURLY', 'MONTHLY']).optional(),
  startAt:            z.coerce.date().optional(),
  endAt:              z.coerce.date().optional(), // ignored for MONTHLY
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type AadhaarUploadInput = z.infer<typeof aadhaarUploadSchema>;
export type UserKycUpdateInput = z.infer<typeof userKycUpdateSchema>;
export type LocationInput = z.infer<typeof locationSchema>;
export type SlotInput = z.infer<typeof slotSchema>;
export type SlotUpdateInput = z.infer<typeof slotUpdateSchema>;
export type DirectBookingInput = z.infer<typeof directBookingSchema>;
export type EditGuestInput = z.infer<typeof editGuestSchema>;

import { z } from 'zod';

/**
 * Indian mobile number, matching the 10-digit field on the forms. Spaces,
 * dashes and a +91 / 91 / 0 prefix are tolerated and stripped, so what gets
 * stored is always the bare 10 digits (e.g. "9876543210").
 */
const mobileSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, ''))
  .refine((v) => /^[6-9]\d{9}$/.test(v), { message: 'Enter a valid 10-digit mobile number' });

const money = (max: number) => z.coerce.number().int().min(0).max(max);

/** One row of the "slots by vehicle type" table on the customer form. */
export const slotGroupSchema = z.object({
  vehicleType: z.enum(['TWO_WHEELER', 'FOUR_WHEELER', 'HEAVY']),
  count:       z.coerce.number().int().min(1).max(10_000),
  hourly:      money(10_000).optional(),
  daily:       money(100_000).optional(),
  monthly:     money(1_000_000).optional(),
}).refine((s) => s.hourly !== undefined || s.daily !== undefined || s.monthly !== undefined, {
  message: 'Enter at least one price for this vehicle type',
  path:    ['hourly'],
});
export type SlotGroupInput = z.infer<typeof slotGroupSchema>;

/** A photo uploaded via /util/lead-uploads/image, referenced by its R2 URL. */
export const photoRefSchema = z.object({
  url:    z.string().url().max(500),
  width:  z.coerce.number().int().min(1).optional(),
  height: z.coerce.number().int().min(1).optional(),
  size:   z.coerce.number().int().min(0).optional(),
});

/**
 * Prospect form submitted from the customer landing pages:
 *  - PARKING  → "List your space" (sign in + contact + full space listing)
 *  - SERVICE  → "Become a service partner"
 *
 * Property address + the space fields are PARKING-only and enforced in the
 * superRefine. On approval, admin turns this one row into a live Vendor +
 * ParkingLocation + Slots in one step, so we collect everything needed.
 */
export const leadSchema = z.object({
  leadType:        z.enum(['PARKING', 'SERVICE']).default('PARKING'),
  serviceCategory: z.string().trim().max(80).optional(),

  // Owner (step 2). For authenticated vendor submissions the backend
  // reads these from the signed-in User row, so the client no longer has
  // to re-send them. Guest SERVICE leads still supply them inline — the
  // controller enforces presence in that case.
  businessName: z.string().trim().min(2).max(120),
  fullName:     z.string().trim().min(2).max(80).optional(),
  email:        z.string().trim().email().max(120).optional(),
  phone:        mobileSchema.optional(),

  // Business (step 2)
  businessPhone:   mobileSchema.optional(),
  businessAddress: z.string().trim().min(3).max(500).optional(),

  // KYC (step 2, optional)
  aadharNumber:    z.string().trim().regex(/^\d{12}$/, 'Aadhaar must be 12 digits').optional(),
  aadharDocUrl:    z.string().url().max(500).optional(),

  // Property address (step 3)
  city:         z.string().trim().min(2).max(60),
  pincode:      z.string().trim().regex(/^[0-9]{6}$/, 'Enter a valid 6-digit pincode').optional(),
  state:        z.string().trim().max(80).optional(),
  district:     z.string().trim().max(80).optional(),
  area:         z.string().trim().max(120).optional(),
  addressLine:  z.string().trim().min(3, 'Add the building, flat or street').max(500).optional(),

  // Space listing (step 3)
  spaceName:       z.string().trim().min(2).max(150).optional(),
  landmark:        z.string().trim().max(200).optional(),
  description:     z.string().trim().max(1000).optional(),
  mapsUrl:         z.string().trim().max(500).optional(),
  latitude:        z.coerce.number().min(-90).max(90).optional(),
  longitude:       z.coerce.number().min(-180).max(180).optional(),
  photos:          z.array(photoRefSchema).max(10).optional(),
  amenityIds:      z.array(z.string().min(1).max(40)).max(50).optional(),
  slotGroups:      z.array(slotGroupSchema).min(1).max(3).optional(),

  // General
  slotsApprox:  z.coerce.number().int().min(1).max(10_000).optional(),
  notes:        z.string().trim().max(1000).optional(),
}).superRefine((v, ctx) => {
  if (v.leadType !== 'PARKING') return;
  const required: [keyof typeof v, string][] = [
    ['businessPhone',   'business phone'],
    ['businessAddress', 'business address'],
    ['spaceName',       'space name'],
    ['pincode',         'pincode'],
    ['state',           'state'],
    ['addressLine',     'full address'],
  ];
  for (const [key, label] of required) {
    if (!v[key]) ctx.addIssue({ code: 'custom', path: [key], message: `Enter the ${label}` });
  }
  if (!v.slotGroups || v.slotGroups.length === 0) {
    ctx.addIssue({ code: 'custom', path: ['slotGroups'], message: 'Add at least one vehicle type with slots and a price' });
  }
});

export type LeadInput = z.infer<typeof leadSchema>;

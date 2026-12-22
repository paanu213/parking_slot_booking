import { prisma } from './prisma.js';
import type { PrismaClient } from '@prisma/client';

/**
 * Entity → prefix map. Each entity gets its own counter in `DisplayIdCounter`,
 * so a space is `SP0001`, a vendor `VN0001`, and the two never collide.
 *
 * User is split by role: admins/sub-admins get `AD`, everyone else `CU`.
 * That's resolved at create time by callers — the helper here just takes the
 * prefix literal.
 */
export const DISPLAY_ID_PREFIX = {
  SPACE:        'SP',
  VENDOR:       'VN',
  VENDOR_LEAD:  'VL',
  SLOT:         'SL',
  BOOKING:      'BK',
  PAYMENT:      'PM',
  QR_ORDER:     'QR',
  QR_BATCH:     'QB',
  ADMIN_USER:   'AD',
  CUSTOMER:     'CU',
} as const;

export type DisplayIdPrefix = typeof DISPLAY_ID_PREFIX[keyof typeof DISPLAY_ID_PREFIX];

/** Prefix regex used when resolving :id params (SP0001, BK12345, …). */
export const DISPLAY_ID_PATTERN = /^[A-Z]{2}\d{4,}$/;

const pad = (n: number) => (n < 10000 ? String(n).padStart(4, '0') : String(n));

export const formatDisplayId = (prefix: string, seq: number): string => `${prefix}${pad(seq)}`;

/**
 * Atomically allocate the next display ID for a prefix. Runs inside the
 * caller's transaction when provided (so the allocation is rolled back
 * if the enclosing create fails) — otherwise opens its own transaction
 * so two concurrent calls never collide.
 */
export const nextDisplayId = async (
  prefix: string,
  tx?: Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>,
): Promise<string> => {
  const client: any = tx ?? prisma;
  // Upsert: either CREATE the row with nextSeq=2 (we'll consume 1), or UPDATE
  // (increment nextSeq by 1). Either way, the seq we just consumed is
  // `result.nextSeq - 1`. Single round-trip, race-safe under MySQL InnoDB
  // (upsert takes a gap lock on the primary key).
  const row = await client.displayIdCounter.upsert({
    where:  { prefix },
    update: { nextSeq: { increment: 1 } },
    create: { prefix, nextSeq: 2 },
  });
  return formatDisplayId(prefix, row.nextSeq - 1);
};

/** True when a string looks like a display ID (SP0001, BK12345, …). */
export const isDisplayId = (s: string): boolean => DISPLAY_ID_PATTERN.test(s);

/**
 * Pick the display-ID prefix for a User row. Admin-tier accounts get `AD`;
 * everyone else (CUSTOMER, VENDOR — the business-entity VN prefix lives on
 * the separate `Vendor` row, not here) gets `CU`.
 */
export const userDisplayPrefix = (role: string | null | undefined): string =>
  role === 'ADMIN' || role === 'SUB_ADMIN' ? DISPLAY_ID_PREFIX.ADMIN_USER : DISPLAY_ID_PREFIX.CUSTOMER;

/**
 * Resolve an incoming :id route parameter to the underlying CUID. If the value
 * looks like a display ID (e.g. `SP0001`), look it up in the given table and
 * return the CUID; if the lookup finds nothing, return the original string so
 * the downstream findUnique produces a clean 404 via the normal path. If the
 * value doesn't look like a display ID, treat it as a CUID and return as-is.
 */
export const resolveEntityId = async (
  table: 'parkingLocation' | 'vendor' | 'vendorLead' | 'slot' | 'booking' | 'payment' | 'qrOrder' | 'qrBatch' | 'user',
  idOrDisplayId: string,
): Promise<string> => {
  if (!isDisplayId(idOrDisplayId)) return idOrDisplayId;
  const row = await (prisma as any)[table].findUnique({
    where:  { displayId: idOrDisplayId },
    select: { id: true },
  });
  return row?.id ?? idOrDisplayId;
};

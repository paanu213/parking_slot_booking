import type { RequestHandler } from 'express';
import { resolveEntityId } from '../lib/displayId.js';

type Table =
  | 'parkingLocation' | 'vendor' | 'vendorLead' | 'slot'
  | 'booking' | 'payment' | 'qrOrder' | 'qrBatch' | 'user';

/**
 * Translate `req.params[paramName]` from a display ID (`SP0001`) into the
 * underlying CUID in place, so every downstream controller/service keeps
 * working with CUIDs without caring whether the URL carried the short or
 * the long form.
 *
 * Non-display-ID values pass through untouched.
 */
export const resolveDisplayId = (table: Table, paramName: string = 'id'): RequestHandler =>
  async (req, _res, next) => {
    try {
      const raw = req.params[paramName];
      if (raw) req.params[paramName] = await resolveEntityId(table, raw);
      next();
    } catch (e) { next(e); }
  };

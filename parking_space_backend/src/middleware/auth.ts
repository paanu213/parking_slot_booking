import type { RequestHandler } from 'express';
import { Forbidden, Unauthorized } from '../lib/http.js';
import { verifyAccessToken, type AccessTokenPayload } from '../lib/jwt.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AccessTokenPayload;
    }
  }
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ')
    ? header.slice(7)
    : (req.cookies?.access_token as string | undefined);
  if (!token) return next(Unauthorized());
  try {
    req.user = verifyAccessToken(token);
    next();
  } catch {
    next(Unauthorized('Invalid or expired token'));
  }
};

/** Like requireAuth, but a missing/invalid token just leaves req.user unset. */
export const optionalAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ')
    ? header.slice(7)
    : (req.cookies?.access_token as string | undefined);
  if (token) {
    try { req.user = verifyAccessToken(token); } catch { /* treat as signed out */ }
  }
  next();
};

/**
 * Vendor-panel gate: a signed-in user with a Vendor row OR at least one
 * listing request of their own. Plain customers who have never submitted
 * "List your space" can't reach the panel.
 */
export const requireVendorPortal: RequestHandler = async (req, _res, next) => {
  const id = req.user?.sub;
  if (!id) return next(Unauthorized());
  const { prisma } = await import('../lib/prisma.js');
  const u = await prisma.user.findUnique({
    where: { id },
    select: { vendor: { select: { id: true } }, _count: { select: { vendorLeads: true } } },
  });
  if (!u) return next(Unauthorized());
  if (!u.vendor && u._count.vendorLeads === 0) {
    return next(Forbidden('No listing request found. Submit your parking space on autosahay.com to get access.'));
  }
  next();
};

export const requireRole =
  (...roles: string[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) return next(Unauthorized());
    if (!roles.includes(req.user.role)) return next(Forbidden('Insufficient role'));
    next();
  };

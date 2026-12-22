import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { authLimiter, otpSendIpLimiter } from '../../middleware/rateLimit.js';
import { loginSchema, registerSchema } from './auth.schema.js';
import { login, logout, me, refresh, register, sendSession, session } from './auth.controller.js';
import { prisma } from '../../lib/prisma.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import { BadRequest, HttpError, Unauthorized } from '../../lib/http.js';
import { sendOtpEmail } from '../../lib/email.js';
import { logger } from '../../config/logger.js';
import { DISPLAY_ID_PREFIX, nextDisplayId, userDisplayPrefix } from '../../lib/displayId.js';
import {
  assertCanSend, discardOtp, generateOtp, OtpLimitError, recordSend, RESEND_COOLDOWN_SEC, verifyOtp,
} from '../../lib/otpStore.js';

import { claimDirectBookings } from '../bookings/bookings.service.js';

const r = Router();

r.post('/register', authLimiter, validate(registerSchema), register);
r.post('/login', authLimiter, validate(loginSchema), login);
r.post('/refresh', refresh);
r.post('/logout', logout);
r.get('/me', requireAuth, me);
r.get('/session', session);

// Update own profile (name / phone)
const updateMeSchema = z.object({
  fullName: z.string().min(2).max(80).optional(),
  phone:    z.string().min(7).max(20).nullable().optional(),
});

r.patch('/me', requireAuth, validate(updateMeSchema), async (req, res, next) => {
  try {
    // Phone is @unique — guard against collisions for a friendlier error
    if (req.body.phone) {
      const existing = await prisma.user.findUnique({ where: { phone: req.body.phone } });
      if (existing && existing.id !== req.user!.sub) {
        throw BadRequest('Another account already uses that phone number');
      }
    }
    const user = await prisma.user.update({
      where: { id: req.user!.sub },
      data:  req.body,
      select: { id: true, email: true, fullName: true, role: true, phone: true, avatarUrl: true },
    });
    res.json({ user });
  } catch (e) { next(e); }
});

// Change own password
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword:     z.string().min(8).max(72),
});

r.post('/change-password', requireAuth, validate(changePasswordSchema), async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body as z.infer<typeof changePasswordSchema>;
    const user = await prisma.user.findUnique({ where: { id: req.user!.sub } });
    if (!user || !user.passwordHash) throw BadRequest('Password change is not available for this account');

    const ok = await verifyPassword(user.passwordHash, currentPassword);
    if (!ok) throw BadRequest('Current password is incorrect');

    await prisma.user.update({
      where: { id: req.user!.sub },
      data:  { passwordHash: await hashPassword(newPassword) },
    });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ── Email OTP ─────────────────────────────────────────────────────────────────
//
// One flow for all three portals:
//  - customer: existing account -> sign-in code; new email -> confirm, then a
//    new-account code (creates a CUSTOMER).
//  - vendor:   same as customer, but a new email creates a VENDOR (+ Vendor
//    row). Existing accounts need a vendor profile or a listing request, the
//    same rule as Google sign-in and the vendor-panel middleware.
//  - admin:    existing admin accounts only, never self-registration.

const ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'SUB_ADMIN'];

const otpRequestSchema = z.object({
  email:     z.string().trim().toLowerCase().email(),
  portal:    z.enum(['customer', 'vendor', 'admin']),
  confirmed: z.boolean().optional(), // customer/vendor: user agreed to new-account creation
});

const otpVerifySchema = z.object({
  email:    z.string().trim().toLowerCase().email(),
  otp:      z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
  portal:   z.enum(['customer', 'vendor', 'admin']),
  // Only used when this code creates a new account.
  fullName: z.string().trim().min(2).max(80).optional(),
  phone:    z.string().trim().regex(/^\+?[0-9 ]{7,20}$/, 'Enter a valid phone number').optional(),
});

/** Same rule as Google sign-in: a vendor profile OR at least one listing request. */
const canUseVendorPortal = async (userId: string) => {
  const access = await prisma.user.findUnique({
    where: { id: userId },
    select: { vendor: { select: { id: true } }, _count: { select: { vendorLeads: true } } },
  });
  return !!access?.vendor || (access?._count.vendorLeads ?? 0) > 0;
};

const NO_LISTING_MSG =
  'This email is registered as a customer, not a parking owner. Submit your space from the website first, then sign in here.';

/** Throws if an existing user may not sign in to the given portal. */
const assertPortalAccess = async (
  user: { id: string; role: string; status: string },
  portal: 'customer' | 'vendor' | 'admin',
) => {
  if (user.status !== 'ACTIVE') throw Unauthorized('Account is not active. Contact support.');
  if (portal === 'admin' && !ADMIN_ROLES.includes(user.role)) {
    throw Unauthorized('No admin account with this email.');
  }
  if (portal === 'vendor' && !(await canUseVendorPortal(user.id))) {
    throw new HttpError(403, NO_LISTING_MSG, 'NO_LISTING');
  }
};

/**
 * Check limits, generate a code, email it, and count the send. If the email
 * provider rejects it, the code is discarded and the send is NOT counted, so a
 * delivery failure never eats into the user's hourly/daily allowance.
 */
const sendCode = async (email: string, isNew: boolean, portal: string) => {
  try {
    assertCanSend(email);
  } catch (e) {
    if (e instanceof OtpLimitError) {
      throw new HttpError(429, e.message, 'OTP_LIMIT', { reason: e.reason, retryAfterSec: e.retryAfterSec });
    }
    throw e;
  }
  const otp = generateOtp(email, isNew, portal);
  try {
    await sendOtpEmail(email, otp);
  } catch (err) {
    discardOtp(email);
    logger.error({ err }, 'OTP email send failed');
    throw new HttpError(502, 'We could not send the code right now. Please try again in a moment.', 'OTP_SEND_FAILED');
  }
  const left = recordSend(email);
  return { resendInSec: RESEND_COOLDOWN_SEC, ...left };
};

// Step 1: check whether the email has an account, then send a code.
r.post('/email-otp/request', otpSendIpLimiter, authLimiter, validate(otpRequestSchema), async (req, res, next) => {
  try {
    const { email, portal, confirmed } = req.body as z.infer<typeof otpRequestSchema>;
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, role: true, status: true },
    });

    if (user) {
      await assertPortalAccess(user, portal);
      const meta = await sendCode(email, false, portal);
      return res.json({ status: 'otp_sent', isNew: false, ...meta });
    }

    if (portal === 'admin') throw Unauthorized('No admin account with this email.');

    // No account yet: the frontend shows "no account yet, create one?" first.
    // Nothing is sent (or counted) until they confirm.
    if (!confirmed) {
      return res.json({ status: 'confirmation_required', isNew: true });
    }

    const meta = await sendCode(email, true, portal);
    return res.json({ status: 'otp_sent', isNew: true, ...meta });
  } catch (e) { next(e); }
});

// Step 2: verify the code and issue a session (creating the account if new).
r.post('/email-otp/verify', authLimiter, validate(otpVerifySchema), async (req, res, next) => {
  try {
    const { email, otp, portal, fullName } = req.body as z.infer<typeof otpVerifySchema>;
    const phone = req.body.phone ? String(req.body.phone).replace(/\s+/g, '') : undefined;

    // Phone is unique: check before consuming the code so the user can fix it
    // and retry with the same code.
    if (phone) {
      const taken = await prisma.user.findUnique({ where: { phone }, select: { email: true } });
      if (taken && taken.email !== email) {
        throw BadRequest('Another account already uses this phone number.');
      }
    }

    const result = verifyOtp(email, otp);
    if (!result.ok) {
      const msg = result.reason === 'expired'
        ? 'The code has expired. Please request a new one.'
        : result.reason === 'locked'
          ? 'Too many incorrect attempts. Please request a new code.'
          : 'Incorrect code. Please check and try again.';
      throw new HttpError(400, msg, result.reason === 'wrong' ? 'OTP_WRONG' : 'OTP_EXPIRED');
    }
    // A code issued for one portal can't be replayed on another.
    if (result.portal !== portal) throw BadRequest('This code was issued for a different sign-in. Please request a new one.');

    const existing = await prisma.user.findUnique({ where: { email } });

    // Existing account (also covers someone registering this email, e.g. via
    // Google, between the request and now).
    if (existing) {
      await assertPortalAccess(existing, portal);
      const user = existing.emailVerified
        ? existing
        : await prisma.user.update({ where: { id: existing.id }, data: { emailVerified: true } });
      return sendSession(res, user);
    }

    if (!result.isNew || portal === 'admin') throw Unauthorized('No account found with this email.');

    const name = fullName || email.split('@')[0];

    if (portal === 'vendor') {
      // New parking owner: User (VENDOR) + Vendor profile, same shape as the
      // old password sign-up.
      const user = await prisma.user.create({
        data: {
          displayId: await nextDisplayId(userDisplayPrefix('VENDOR')),
          email,
          fullName: name,
          phone: phone ?? null,
          passwordHash: null,
          role: 'VENDOR',
          status: 'ACTIVE',
          emailVerified: true,
          provider: 'EMAIL',
          vendor: {
            create: {
              displayId: await nextDisplayId(DISPLAY_ID_PREFIX.VENDOR),
              businessName: name,
              contactPhone: phone ?? '',
              address: '',
            },
          },
        },
      });
      return sendSession(res, user);
    }

    // New customer.
    const user = await prisma.user.create({
      data: {
        displayId: await nextDisplayId(DISPLAY_ID_PREFIX.CUSTOMER),
        email,
        fullName: name,
        phone: phone ?? null,
        passwordHash: null,
        role: 'CUSTOMER',
        status: 'ACTIVE',
        emailVerified: true,
        provider: 'EMAIL',
      },
    });
    await claimDirectBookings(user.id, user.email).catch(() => {});
    return sendSession(res, user);
  } catch (e) { next(e); }
});

export default r;

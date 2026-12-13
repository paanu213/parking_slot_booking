import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import { loginSchema, registerSchema } from './auth.schema.js';
import { login, logout, me, refresh, register } from './auth.controller.js';
import { prisma } from '../../lib/prisma.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import { BadRequest, Unauthorized } from '../../lib/http.js';
import { sendOtpEmail } from '../../lib/ses.js';
import { generateOtp, verifyOtp } from '../../lib/otpStore.js';
import { issueTokens, registerUser } from './auth.service.js';
import { claimDirectBookings } from '../bookings/bookings.service.js';

const r = Router();

r.post('/register', authLimiter, validate(registerSchema), register);
r.post('/login', authLimiter, validate(loginSchema), login);
r.post('/refresh', refresh);
r.post('/logout', logout);
r.get('/me', requireAuth, me);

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

const otpRequestSchema = z.object({
  email:     z.string().email(),
  portal:    z.enum(['customer', 'vendor', 'admin']),
  confirmed: z.boolean().optional(), // customer only: user agreed to new-account creation
});

const otpVerifySchema = z.object({
  email:  z.string().email(),
  otp:    z.string().length(6),
  portal: z.enum(['customer', 'vendor', 'admin']),
});

// Step 1 — check existence and send OTP.
r.post('/email-otp/request', authLimiter, validate(otpRequestSchema), async (req, res, next) => {
  try {
    const { email, portal, confirmed } = req.body as z.infer<typeof otpRequestSchema>;
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      select: { id: true, email: true, fullName: true, role: true, status: true },
    });

    if (user) {
      // Existing user — check role matches the portal.
      const adminRoles = ['SUPER_ADMIN', 'ADMIN', 'SUB_ADMIN'];
      if (portal === 'admin'  && !adminRoles.includes(user.role)) throw Unauthorized('No admin account with this email.');
      if (portal === 'vendor' && user.role !== 'VENDOR') throw Unauthorized('No vendor account with this email.');
      if (user.status !== 'ACTIVE') throw Unauthorized('Account is not active. Contact support.');

      const otp = generateOtp(email, false, portal);
      await sendOtpEmail(email, otp);
      return res.json({ status: 'otp_sent', isNew: false });
    }

    // No account found.
    if (portal === 'vendor' || portal === 'admin') {
      throw Unauthorized('No account found with this email.');
    }

    // Customer portal — new account flow.
    if (!confirmed) {
      // Tell the frontend so it can show the consent message; don't send OTP yet.
      return res.json({ status: 'confirmation_required', isNew: true });
    }

    // Customer confirmed — send OTP; account will be created on /verify.
    const otp = generateOtp(email, true, portal);
    await sendOtpEmail(email, otp);
    return res.json({ status: 'otp_sent', isNew: true });
  } catch (e) { next(e); }
});

// Step 2 — verify OTP and issue session.
r.post('/email-otp/verify', authLimiter, validate(otpVerifySchema), async (req, res, next) => {
  try {
    const { email, otp, portal } = req.body as z.infer<typeof otpVerifySchema>;
    const result = verifyOtp(email, otp);

    if (!result.ok) {
      const msg = result.reason === 'expired'
        ? 'The code has expired. Please request a new one.'
        : result.reason === 'locked'
          ? 'Too many incorrect attempts. Please request a new code.'
          : 'Incorrect code. Please check and try again.';
      throw BadRequest(msg);
    }

    const normalEmail = email.toLowerCase().trim();

    if (result.isNew) {
      // Create a new CUSTOMER account — only reachable when portal === 'customer'
      // and user confirmed new-account creation.
      const user = await prisma.user.create({
        data: {
          email: normalEmail,
          fullName: normalEmail.split('@')[0], // placeholder; user can update in profile
          passwordHash: null,
          role: 'CUSTOMER',
          status: 'ACTIVE',
          emailVerified: true,
          provider: 'EMAIL',
        },
      });
      await claimDirectBookings(user.id, user.email).catch(() => {});
      const tokens = await issueTokens(user);
      return res.json({ ...tokens, user: { id: tokens.user.id, email: tokens.user.email, fullName: tokens.user.fullName, role: tokens.user.role } });
    }

    const user = await prisma.user.findUnique({ where: { email: normalEmail } });
    if (!user || user.status !== 'ACTIVE') throw Unauthorized('Account is not active.');

    // Mark email as verified if it wasn't already.
    if (!user.emailVerified) {
      await prisma.user.update({ where: { id: user.id }, data: { emailVerified: true } });
    }

    const adminRoles = ['SUPER_ADMIN', 'ADMIN', 'SUB_ADMIN'];
    if (portal === 'admin'  && !adminRoles.includes(user.role)) throw Unauthorized('No admin account with this email.');
    if (portal === 'vendor' && user.role !== 'VENDOR')          throw Unauthorized('No vendor account with this email.');

    const tokens = await issueTokens(user);
    return res.json({ ...tokens, user: { id: tokens.user.id, email: tokens.user.email, fullName: tokens.user.fullName, role: tokens.user.role } });
  } catch (e) { next(e); }
});

export default r;

import crypto from 'node:crypto';

interface OtpEntry {
  otp: string;
  expiresAt: number;
  attempts: number;
  isNew: boolean;
  portal: string;
  lastSentAt: number;
}

// In-memory OTP store. TTL is short (5 min) so server restarts are acceptable.
const store = new Map<string, OtpEntry>();

const OTP_TTL_MS = 5 * 60 * 1000;       // 5 minutes
const RESEND_COOLDOWN_MS = 60 * 1000;    // 1 OTP per email per minute
const MAX_ATTEMPTS = 3;

function normalise(email: string): string {
  return email.toLowerCase().trim();
}

export function generateOtp(email: string, isNew: boolean, portal: string): string {
  const key = normalise(email);
  const existing = store.get(key);

  if (existing && Date.now() - existing.lastSentAt < RESEND_COOLDOWN_MS) {
    throw new Error('Please wait before requesting another code.');
  }

  const otp = crypto.randomInt(100_000, 999_999).toString();
  store.set(key, {
    otp,
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
    isNew,
    portal,
    lastSentAt: Date.now(),
  });
  return otp;
}

export type VerifyResult =
  | { ok: true; isNew: boolean }
  | { ok: false; reason: 'expired' | 'wrong' | 'locked' };

export function verifyOtp(email: string, otp: string): VerifyResult {
  const key = normalise(email);
  const entry = store.get(key);

  if (!entry || Date.now() > entry.expiresAt) {
    store.delete(key);
    return { ok: false, reason: 'expired' };
  }

  if (entry.attempts >= MAX_ATTEMPTS) {
    store.delete(key);
    return { ok: false, reason: 'locked' };
  }

  if (entry.otp !== otp) {
    entry.attempts++;
    if (entry.attempts >= MAX_ATTEMPTS) store.delete(key);
    return { ok: false, reason: 'wrong' };
  }

  const isNew = entry.isNew;
  store.delete(key);
  return { ok: true, isNew };
}

// Prune expired entries every 10 minutes to avoid unbounded growth.
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of store) {
    if (now > v.expiresAt) store.delete(k);
  }
}, 10 * 60 * 1000).unref();

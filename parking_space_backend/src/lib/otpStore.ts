import crypto from 'node:crypto';

/**
 * In-memory email OTP store + per-email send limits.
 *
 * Two separate maps:
 *  - `codes`: the one live code per email (5 min TTL, 3 wrong tries).
 *  - `sends`: timestamps of every code actually emailed to that address in the
 *    last 24h. Kept apart from `codes` so verifying (or failing) a code does not
 *    reset the counters.
 *
 * Send limits (same for sign-in and new-account codes, to stop bots using us
 * to spam an inbox or burn SES reputation):
 *  - 1 code per 60 s            (resend timer)
 *  - 5 codes per rolling hour
 *  - 10 codes per rolling 24 h
 *
 * Single-process memory is fine for this deployment (one Node process on
 * Hostinger). A restart clears the counters, which only ever errs toward
 * letting a genuine user in.
 */

interface CodeEntry {
  otp: string;
  expiresAt: number;
  attempts: number;
  isNew: boolean;
  portal: string;
}

const codes = new Map<string, CodeEntry>();
const sends = new Map<string, number[]>();

const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 3;

export const RESEND_COOLDOWN_SEC = 60;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
export const MAX_SENDS_PER_HOUR = 5;
export const MAX_SENDS_PER_DAY = 10;

const normalise = (email: string) => email.toLowerCase().trim();

export type OtpLimitReason = 'cooldown' | 'hourly' | 'daily';

/** Thrown when a send would exceed a limit. `retryAfterSec` says when it frees up. */
export class OtpLimitError extends Error {
  constructor(public reason: OtpLimitReason, public retryAfterSec: number) {
    super(
      reason === 'cooldown'
        ? `Please wait ${retryAfterSec}s before requesting another code.`
        : reason === 'hourly'
          ? `Too many codes requested for this email. Try again in ${Math.ceil(retryAfterSec / 60)} min.`
          : 'Daily limit reached for this email. Please try again tomorrow.',
    );
  }
}

const recentSends = (key: string, now: number) => {
  const list = (sends.get(key) ?? []).filter((t) => now - t < DAY_MS);
  sends.set(key, list);
  return list;
};

/** Throw OtpLimitError if another code can't be sent to this email right now. */
export function assertCanSend(email: string): void {
  const now = Date.now();
  const list = recentSends(normalise(email), now);
  if (list.length === 0) return;

  const last = list[list.length - 1];
  const sinceLast = now - last;
  if (sinceLast < RESEND_COOLDOWN_SEC * 1000) {
    throw new OtpLimitError('cooldown', Math.ceil((RESEND_COOLDOWN_SEC * 1000 - sinceLast) / 1000));
  }

  if (list.length >= MAX_SENDS_PER_DAY) {
    throw new OtpLimitError('daily', Math.ceil((list[0] + DAY_MS - now) / 1000));
  }

  const lastHour = list.filter((t) => now - t < HOUR_MS);
  if (lastHour.length >= MAX_SENDS_PER_HOUR) {
    throw new OtpLimitError('hourly', Math.ceil((lastHour[0] + HOUR_MS - now) / 1000));
  }
}

/** Create (or replace) the live code for this email. Does NOT count as a send. */
export function generateOtp(email: string, isNew: boolean, portal: string): string {
  const otp = crypto.randomInt(100_000, 1_000_000).toString();
  codes.set(normalise(email), { otp, expiresAt: Date.now() + OTP_TTL_MS, attempts: 0, isNew, portal });
  return otp;
}

/** Record a successful send (call only after the email provider accepted it). */
export function recordSend(email: string): { sendsLeftToday: number; sendsLeftThisHour: number } {
  const key = normalise(email);
  const now = Date.now();
  const list = recentSends(key, now);
  list.push(now);
  sends.set(key, list);
  const lastHour = list.filter((t) => now - t < HOUR_MS).length;
  return {
    sendsLeftToday: Math.max(0, MAX_SENDS_PER_DAY - list.length),
    sendsLeftThisHour: Math.max(0, MAX_SENDS_PER_HOUR - lastHour),
  };
}

/** Drop the live code (e.g. the email failed to send, so the code is unusable). */
export function discardOtp(email: string): void {
  codes.delete(normalise(email));
}

export type VerifyResult =
  | { ok: true; isNew: boolean; portal: string }
  | { ok: false; reason: 'expired' | 'wrong' | 'locked' };

export function verifyOtp(email: string, otp: string): VerifyResult {
  const key = normalise(email);
  const entry = codes.get(key);

  if (!entry || Date.now() > entry.expiresAt) {
    codes.delete(key);
    return { ok: false, reason: 'expired' };
  }

  // Constant-time compare so response timing can't leak digits.
  const match =
    entry.otp.length === otp.length &&
    crypto.timingSafeEqual(Buffer.from(entry.otp), Buffer.from(otp));

  if (!match) {
    entry.attempts++;
    if (entry.attempts >= MAX_ATTEMPTS) {
      codes.delete(key);
      return { ok: false, reason: 'locked' };
    }
    return { ok: false, reason: 'wrong' };
  }

  codes.delete(key);
  return { ok: true, isNew: entry.isNew, portal: entry.portal };
}

// Housekeeping: drop expired codes and send history older than 24h.
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of codes) if (now > v.expiresAt) codes.delete(k);
  for (const [k, list] of sends) {
    const kept = list.filter((t) => now - t < DAY_MS);
    if (kept.length) sends.set(k, kept);
    else sends.delete(k);
  }
}, 10 * 60 * 1000).unref();

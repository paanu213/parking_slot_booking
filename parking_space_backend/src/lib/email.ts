/**
 * Email service — Amazon SES.
 *
 * One place for: the SES client, a low-level `sendEmail`, a branded responsive
 * layout (`renderEmail`), and every transactional template the app sends.
 *
 * Two send modes:
 *  - `sendEmail(...)`   throws on failure. Use it where the user is waiting on
 *                       the result (the sign-in OTP) and must be told to retry.
 *  - `sendEmailSafe(...)` never throws; it logs and resolves. Use it for
 *                       communication mail that must never break the business
 *                       transaction it rides on (a booking, an approval, etc.).
 */
import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

// ── Brand / sender identity ─────────────────────────────────────────────────
const BRAND = 'AutoSahay';
const FROM_EMAIL = env.SES_FROM_EMAIL ?? 'noreply@autosahay.com';
const SUPPORT_EMAIL = 'support@autosahay.com';
const BRAND_COLOR = '#047857';   // emerald-700, matches the app accent
const INK = '#0f172a';           // slate-900
const MUTED = '#64748b';         // slate-500

let _client: SESClient | null = null;
function getClient(): SESClient {
  if (!_client) {
    if (!env.SES_ACCESS_KEY_ID || !env.SES_SECRET_ACCESS_KEY || !env.SES_REGION) {
      throw new Error(
        'Amazon SES is not configured. Set SES_REGION, SES_ACCESS_KEY_ID, and SES_SECRET_ACCESS_KEY.',
      );
    }
    _client = new SESClient({
      region: env.SES_REGION,
      credentials: {
        accessKeyId: env.SES_ACCESS_KEY_ID,
        secretAccessKey: env.SES_SECRET_ACCESS_KEY,
      },
    });
  }
  return _client;
}

export interface SendEmailArgs {
  to: string | string[];
  subject: string;
  html: string;
  /** Plain-text fallback. Auto-derived from `html` when omitted. */
  text?: string;
  replyTo?: string;
}

/** Low-level send. Throws if SES is unconfigured or the API call fails. */
export async function sendEmail({ to, subject, html, text, replyTo }: SendEmailArgs): Promise<void> {
  const client = getClient();
  const ToAddresses = Array.isArray(to) ? to : [to];

  await client.send(
    new SendEmailCommand({
      Source: `${BRAND} <${FROM_EMAIL}>`,
      Destination: { ToAddresses },
      ...(replyTo ? { ReplyToAddresses: [replyTo] } : {}),
      Message: {
        Subject: { Data: subject, Charset: 'UTF-8' },
        Body: {
          Html: { Data: html, Charset: 'UTF-8' },
          Text: { Data: text ?? htmlToText(html), Charset: 'UTF-8' },
        },
      },
    }),
  );
}

/** Best-effort send: logs and swallows errors so callers can fire-and-forget. */
export async function sendEmailSafe(args: SendEmailArgs): Promise<void> {
  try {
    await sendEmail(args);
  } catch (err) {
    logger.warn({ err, subject: args.subject }, 'Email send failed (non-blocking)');
  }
}

// ── Branded layout ──────────────────────────────────────────────────────────
export interface EmailLayout {
  /** Big heading at the top of the card. */
  title: string;
  /** Inner HTML for the body (already-escaped content). */
  bodyHtml: string;
  /** Hidden inbox-preview line. */
  preheader?: string;
  /** Optional call-to-action button. */
  cta?: { label: string; url: string };
}

/**
 * Wrap body content in the branded, email-client-safe shell. Uses inline styles
 * and a simple centered card (no external CSS, no web fonts) so it renders
 * consistently across Gmail / Outlook / Apple Mail.
 */
export function renderEmail({ title, bodyHtml, preheader, cta }: EmailLayout): string {
  const year = new Date().getFullYear();
  const ctaHtml = cta
    ? `<tr><td style="padding:8px 0 4px">
         <a href="${escapeAttr(cta.url)}" style="display:inline-block;background:${BRAND_COLOR};color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:10px">${escapeHtml(cta.label)}</a>
       </td></tr>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;">
${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preheader)}</div>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0">
      <tr><td style="background:${BRAND_COLOR};padding:18px 28px">
        <span style="color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:20px;font-weight:700;letter-spacing:-0.3px">${BRAND}</span>
      </td></tr>
      <tr><td style="padding:28px;font-family:Arial,Helvetica,sans-serif">
        <h1 style="margin:0 0 14px;font-size:21px;line-height:1.3;color:${INK}">${escapeHtml(title)}</h1>
        <div style="font-size:15px;line-height:1.6;color:#334155">${bodyHtml}</div>
        <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:18px">${ctaHtml}</table>
      </td></tr>
      <tr><td style="padding:18px 28px;border-top:1px solid #e2e8f0;font-family:Arial,Helvetica,sans-serif">
        <p style="margin:0;font-size:12px;line-height:1.6;color:${MUTED}">
          Need help? Write to <a href="mailto:${SUPPORT_EMAIL}" style="color:${BRAND_COLOR};text-decoration:none">${SUPPORT_EMAIL}</a>.<br>
          &copy; ${year} ${BRAND}. All rights reserved.
        </p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

// ── Helpers ─────────────────────────────────────────────────────────────────
function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string),
  );
}
function escapeAttr(s: string): string {
  return escapeHtml(s);
}
/** Crude but serviceable HTML to text for the plain-text MIME part. */
function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<head[\s\S]*?<\/head>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h1|h2|h3|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ── Templates ───────────────────────────────────────────────────────────────

/** Sign-in one-time code. Strict send (the user is waiting to log in). */
export async function sendOtpEmail(to: string, otp: string): Promise<void> {
  const html = renderEmail({
    title: 'Your sign-in code',
    preheader: `Your ${BRAND} code is ${otp}. It expires in 5 minutes.`,
    bodyHtml: `
      <p style="margin:0 0 12px">Use this code to sign in to ${BRAND}. It expires in 5 minutes.</p>
      <div style="font-size:34px;font-weight:700;letter-spacing:8px;color:${INK};background:#f1f5f9;border-radius:12px;text-align:center;padding:16px 0;margin:4px 0 12px">${escapeHtml(otp)}</div>
      <p style="margin:0;color:${MUTED};font-size:13px">If you did not request this, you can safely ignore this email.</p>
    `,
  });
  await sendEmail({ to, subject: `Your ${BRAND} sign-in code: ${otp}`, html });
}

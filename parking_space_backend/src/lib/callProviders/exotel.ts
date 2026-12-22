/**
 * Exotel — real telephony via the Voice v1 "Connect two numbers" API
 * (POST /v1/Accounts/:sid/Calls/connect). Dials `From` first; once that leg
 * answers, dials `To` and bridges them — exactly the caller-then-owner
 * sequence this feature needs, so callerE164 is From and ownerE164 is To
 * (neither ever sees the other's real number, only the ExoPhone).
 *
 * Docs: https://developer.exotel.com/docs/voice-v1/api-reference/connect-two-numbers
 *       https://developer.exotel.com/docs/voice-v1/api-reference/status-callback
 *       https://developer.exotel.com/api/call-details
 * Auth: HTTP Basic, api_key:api_token. Base URL: https://<subdomain>/v1/Accounts/<sid>/
 *
 * How the outcome is read:
 *  - The overall `Status` is "completed" as soon as the CALLER picked up, even
 *    if the owner never answered. The real outcome is per leg: Legs[0] is the
 *    caller (From), Legs[1] the owner (To). Leg status is one of completed,
 *    busy, failed, no-answer, canceled, or null (leg never attempted).
 *  - Talk time is `ConversationDuration` (bridged seconds), not leg time.
 *  - Callbacks "may be delayed or fail" per Exotel, so `fetchCall` reads the
 *    Call Details API as a fallback (calls.service reconciles stuck calls).
 *  - Price is only filled in ~2 min after hang-up, so cost comes from a later
 *    Call Details read, not from the callback.
 *
 * Exotel's StatusCallback has no signature/HMAC — see EXOTEL_WEBHOOK_SECRET in
 * env.ts and the check in modules/webhooks/webhooks.routes.ts; parseWebhook
 * here only maps the payload, it doesn't (and can't) verify authenticity.
 */
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { ServerError } from '../../lib/http.js';
import type {
  CallProvider, InitiateMaskedCallParams, InitiateMaskedCallResult, NormalizedCallEvent, NormalizedCallStatus,
} from './types.js';

interface ExotelCallResponse {
  Call?: {
    Sid: string;
    Status: string;
    Duration?: string | number | null;
    Price?: string | number | null;
    RecordingUrl?: string | null;
    Details?: {
      ConversationDuration?: number | string | null;
      Leg1Status?: string | null;
      Leg2Status?: string | null;
    };
    [k: string]: unknown;
  };
  RestException?: { Status: number; Message: string; Code?: number };
}

const authHeader = () =>
  'Basic ' + Buffer.from(`${env.EXOTEL_API_KEY}:${env.EXOTEL_API_TOKEN}`).toString('base64');

const baseUrl = () => `https://${env.EXOTEL_SUBDOMAIN}/v1/Accounts/${env.EXOTEL_ACCOUNT_SID}`;

/** Callback URL Exotel posts call-lifecycle updates to — the secret query param is checked in webhooks.routes.ts. */
const statusCallbackUrl = () =>
  `${env.API_BASE_URL}/api/webhooks/call/exotel?token=${encodeURIComponent(env.EXOTEL_WEBHOOK_SECRET ?? '')}`;

const lc = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '');
const num = (v: unknown): number | undefined => {
  if (v === null || v === undefined || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

/**
 * Turn the overall status + the two leg statuses into our state machine.
 * Caller-side failures (they didn't pick up our call to them) are FAILED with
 * a CALLER_* hangupCause: the owner's phone never rang, so they must not count
 * toward the owner's limits or show "owner didn't answer".
 */
export const mapExotelOutcome = (
  overallRaw: string,
  leg1Raw: string,
  leg2Raw: string,
): { status: NormalizedCallStatus; hangupCause?: string } | null => {
  const overall = lc(overallRaw);
  const leg1 = lc(leg1Raw);
  const leg2 = lc(leg2Raw);

  // Still going: nothing terminal to apply.
  if (overall === 'queued' || overall === 'ringing' || overall === 'in-progress') return null;

  // Caller's own leg never connected.
  if (leg1 && leg1 !== 'completed') {
    const cause = leg1 === 'no-answer' ? 'CALLER_NO_ANSWER'
      : leg1 === 'busy' ? 'CALLER_BUSY'
      : leg1 === 'canceled' || leg1 === 'cancelled' ? 'CALLER_CANCELLED'
      : 'CALLER_FAILED';
    return { status: 'FAILED', hangupCause: cause };
  }

  // Caller answered; the owner leg decides the outcome.
  if (leg2) {
    switch (leg2) {
      case 'completed': return { status: 'COMPLETED' };
      case 'no-answer': return { status: 'NO_ANSWER' };
      case 'busy':      return { status: 'BUSY' };
      // Owner's phone was ringing and the caller hung up first.
      case 'canceled':
      case 'cancelled': return { status: 'CANCELLED', hangupCause: 'CALLER_HUNG_UP' };
      case 'null':      return { status: 'FAILED', hangupCause: 'OWNER_NOT_DIALLED' };
      default:          return { status: 'FAILED', hangupCause: `OWNER_${leg2.toUpperCase().replace(/-/g, '_')}` };
    }
  }

  // Caller answered but the owner leg was never attempted.
  if (leg1 === 'completed') return { status: 'FAILED', hangupCause: 'OWNER_NOT_DIALLED' };

  // No leg info at all (older payload shape): fall back to the overall status.
  switch (overall) {
    case 'completed': return { status: 'COMPLETED' };
    case 'no-answer': return { status: 'NO_ANSWER' };
    case 'busy':      return { status: 'BUSY' };
    case 'failed':    return { status: 'FAILED' };
    case 'canceled':
    case 'cancelled': return { status: 'CANCELLED' };
    default:
      logger.warn({ event: 'exotel_unknown_status', overall }, 'Unrecognized Exotel call status, treating as FAILED');
      return { status: 'FAILED', hangupCause: `UNKNOWN_${overall || 'EMPTY'}` };
  }
};

/** Legs arrive as a JSON array; tolerate a qs-parsed object ({ '0': {...} }) too. */
const legsOf = (raw: unknown): Array<Record<string, unknown>> => {
  if (Array.isArray(raw)) return raw as Array<Record<string, unknown>>;
  if (raw && typeof raw === 'object') return Object.values(raw as Record<string, Record<string, unknown>>);
  return [];
};

const legStatus = (leg: Record<string, unknown> | undefined): string => {
  if (!leg) return '';
  const s = leg.Status;
  return s === null ? 'null' : lc(s);
};

export const exotelProvider: CallProvider = {
  name: 'exotel',

  async initiateMaskedCall(p: InitiateMaskedCallParams): Promise<InitiateMaskedCallResult> {
    if (!env.EXOTEL_API_KEY || !env.EXOTEL_API_TOKEN || !env.EXOTEL_ACCOUNT_SID) {
      throw ServerError('Exotel is not configured. Set EXOTEL_API_KEY / EXOTEL_API_TOKEN / EXOTEL_ACCOUNT_SID');
    }

    const form = new URLSearchParams({
      From:       p.callerE164,
      To:         p.ownerE164,
      CallerId:   p.virtualNumber,
      CallType:   'trans',
      TimeLimit:  '300',  // 5 min hard cap: a "please move your car" call never needs longer, and it caps cost
      TimeOut:    '30',   // ring each leg for up to 30 s
      Record:     p.record ? 'true' : 'false',
      CustomField: p.sessionId.slice(0, 128),
      StatusCallback: statusCallbackUrl(),
      // JSON gives us the Legs array (caller vs owner outcome) in a clean shape.
      StatusCallbackContentType: 'application/json',
    });
    // Exotel wants this as an array (StatusCallbackEvents[0]=...), not a
    // comma-joined string — that form is rejected with "Invalid 'StatusCallbackEvents'".
    form.append('StatusCallbackEvents[0]', 'terminal');
    form.append('StatusCallbackEvents[1]', 'answered');

    let res: Response;
    try {
      res = await fetch(`${baseUrl()}/Calls/connect.json`, {
        method: 'POST',
        headers: { Authorization: authHeader(), 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: form,
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err) {
      logger.error({ event: 'exotel_call_create_unreachable', err }, 'Exotel API unreachable');
      throw Object.assign(ServerError('Calling service is not reachable right now. Please try again in a minute.'), {
        debug: { network: true, error: err instanceof Error ? err.message : String(err) },
      });
    }
    const body = (await res.json().catch(() => null)) as ExotelCallResponse | null;

    if (!res.ok || !body?.Call?.Sid) {
      const message = body?.RestException?.Message ?? `HTTP ${res.status}`;
      logger.error({ event: 'exotel_call_create_failed', status: res.status, body }, 'Exotel call creation failed');
      // Keep the raw provider response on the error so the failed CallSession can store it —
      // otherwise the only evidence of why a placement failed lives in server logs.
      throw Object.assign(ServerError(`Exotel call could not be placed: ${message}`), {
        debug: {
          httpStatus: res.status, body, via: res.headers.get('server'), contentType: res.headers.get('content-type'),
          callerId: p.virtualNumber,
        },
      });
    }

    return { providerCallId: body.Call.Sid, status: body.Call.Status, raw: body };
  },

  parseWebhook(body: unknown): NormalizedCallEvent | null {
    const b = (body ?? {}) as Record<string, unknown>;
    const callSid = String(b.CallSid ?? b.Sid ?? '');
    const eventType = lc(b.EventType);
    const legs = legsOf(b.Legs);
    const leg1 = legStatus(legs[0]);
    const leg2 = legStatus(legs[1]);
    const recordingUrl = typeof b.RecordingUrl === 'string' && b.RecordingUrl ? b.RecordingUrl : undefined;

    // "answered": a leg picked up. If the owner's leg shows any answer/talk
    // time they're bridged; otherwise the caller answered and the owner is
    // now being dialled.
    if (eventType === 'answered') {
      const ownerLeg = legs[1];
      const ownerUp = !!ownerLeg && ((num(ownerLeg.OnCallDuration) ?? 0) > 0
        || (lc(ownerLeg.AnsweredBy) !== '' && lc(ownerLeg.AnsweredBy) !== 'na'));
      return { providerCallId: callSid, status: ownerUp ? 'BRIDGED' : 'CALLER_ANSWERED', raw: body };
    }

    const outcome = mapExotelOutcome(String(b.Status ?? b.CallStatus ?? ''), leg1, leg2);
    if (!outcome) return null;

    return {
      providerCallId: callSid,
      status:       outcome.status,
      hangupCause:  outcome.hangupCause,
      recordingUrl,
      durationSec:  num(b.ConversationDuration) ?? (outcome.status === 'COMPLETED' ? undefined : 0),
      raw: body,
    };
  },

  async fetchCall(providerCallId: string): Promise<NormalizedCallEvent | null> {
    if (!env.EXOTEL_API_KEY || !env.EXOTEL_API_TOKEN || !env.EXOTEL_ACCOUNT_SID) return null;
    const res = await fetch(
      `${baseUrl()}/Calls/${encodeURIComponent(providerCallId)}.json?details=true`,
      { headers: { Authorization: authHeader(), Accept: 'application/json' }, signal: AbortSignal.timeout(10_000) },
    );
    const body = (await res.json().catch(() => null)) as ExotelCallResponse | null;
    const call = body?.Call;
    if (!res.ok || !call) {
      logger.warn({ event: 'exotel_call_details_failed', status: res.status, providerCallId }, 'Exotel call details lookup failed');
      return null;
    }

    const d = call.Details ?? {};
    const leg1 = d.Leg1Status === null ? 'null' : lc(d.Leg1Status);
    const leg2 = d.Leg2Status === null ? 'null' : lc(d.Leg2Status);
    const price = num(call.Price);

    const outcome = mapExotelOutcome(call.Status, leg1, leg2);
    if (!outcome) {
      // Still live. If the owner leg already has a status the call is bridged.
      const overall = lc(call.Status);
      if (overall !== 'in-progress') return null;
      const status: NormalizedCallStatus = leg2 && leg2 !== 'null' ? 'BRIDGED' : leg1 ? 'CALLER_ANSWERED' : 'RINGING_CALLER';
      return { providerCallId, status, raw: body };
    }

    return {
      providerCallId,
      status:       outcome.status,
      hangupCause:  outcome.hangupCause,
      durationSec:  num(d.ConversationDuration) ?? (outcome.status === 'COMPLETED' ? num(call.Duration) : 0),
      recordingUrl: call.RecordingUrl || undefined,
      costPaise:    price !== undefined ? Math.round(Math.abs(price) * 100) : undefined,
      raw: body,
    };
  },
};

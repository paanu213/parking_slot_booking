/**
 * Background cleanup of ephemeral, ever-growing rows.
 *
 * These tables only accumulate: a RefreshToken per login, a LookupAttempt per
 * blocked plate scan. Left unbounded they bloat the table and its indexes, and
 * every insert pays more index-maintenance I/O over time. Pruning them keeps
 * write cost flat on the shared Hostinger MySQL instance.
 *
 * Deliberately NOT pruned here: AuditLog (security/compliance record — purge it
 * only on an explicit retention policy, not automatically).
 */
import { prisma } from './prisma.js';
import { logger } from '../config/logger.js';
import { reconcileCalls } from '../modules/calls/calls.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const LOOKUP_RETENTION_DAYS = 30;

export const pruneEphemeralData = async () => {
  const now = new Date();
  try {
    // Dead refresh tokens: expired, or explicitly revoked. Neither can ever be
    // used again, so there is nothing to keep.
    const tokens = await prisma.refreshToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: now } }, { revokedAt: { not: null } }] },
    });

    // Rate-limit telemetry older than the retention window.
    const lookups = await prisma.lookupAttempt.deleteMany({
      where: { createdAt: { lt: new Date(now.getTime() - LOOKUP_RETENTION_DAYS * DAY_MS) } },
    });

    if (tokens.count || lookups.count) {
      logger.info(
        { refreshTokens: tokens.count, lookupAttempts: lookups.count },
        'Maintenance prune complete',
      );
    }
  } catch (err) {
    // Best-effort: a cleanup hiccup must never crash the server.
    logger.warn({ err }, 'Maintenance prune failed (will retry next cycle)');
  }
};

/**
 * Schedule the prune: once shortly after boot (so a long-running process still
 * cleans up), then every 24h. `unref()` so this timer never keeps the process
 * alive on its own.
 */
export const startMaintenance = () => {
  setTimeout(() => void pruneEphemeralData(), 60_000).unref();
  setInterval(() => void pruneEphemeralData(), DAY_MS).unref();

  // Masked calls: re-read stuck calls from the provider, close stale ones, and
  // fill in cost. Cheap (indexed, bounded to 25 rows per pass).
  const sweepCalls = () =>
    reconcileCalls().catch((err) => logger.warn({ err }, 'Call reconcile sweep failed (will retry next cycle)'));
  setInterval(() => void sweepCalls(), 5 * 60_000).unref();
};

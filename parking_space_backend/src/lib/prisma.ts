import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

/**
 * Direct Prisma client. `DATABASE_URL` is now the raw MySQL connection
 * string (same shape as `DIRECT_URL`), not a Prisma Accelerate `prisma://`
 * URL — Accelerate was retired for external databases on 2026-12-08, which
 * took production down until the env-var was swapped.
 *
 * Hostinger CloudLinux has historically killed long-idle processes and
 * thrown the Prisma query engine's "timer has gone away" panic. The
 * mitigations that keep that at bay with a direct connection:
 *   - append `?connection_limit=5&pool_timeout=10&connect_timeout=10` to
 *     DATABASE_URL (small pool, fail-fast on exhausted / stuck connections)
 *   - keep the Node process warm with an external pinger on /health so
 *     Hostinger's idle-process killer never fires
 *
 * `@prisma/extension-accelerate` was removed alongside this change; without
 * Accelerate there's nothing for it to extend, and the dependency was the
 * only reason we were still paying attention to Prisma's console.prisma.io
 * schema-connection drift (see the earlier production-deploy-gotchas memory).
 */
export const prisma = new PrismaClient({
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

process.on('beforeExit', async () => {
  await prisma.$disconnect();
});

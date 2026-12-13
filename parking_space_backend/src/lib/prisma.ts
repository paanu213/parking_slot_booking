import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

/**
 * Direct Prisma client. `DATABASE_URL` is a plain `mysql://` connection
 * string, not a Prisma Accelerate `prisma://` URL — Accelerate was retired
 * for external databases on 2026-12-08, which took production down until
 * the env-var was swapped (see memory: hostinger-prisma-engine).
 *
 * Hostinger CloudLinux has historically killed long-idle processes and
 * thrown the Prisma query engine's "timer has gone away" panic. Mitigations
 * that keep that at bay with a direct connection:
 *   - append `?connection_limit=5&pool_timeout=10&connect_timeout=10` to
 *     DATABASE_URL (small pool, fail-fast on exhausted / stuck connections)
 *   - keep the Node process warm with an external pinger on /health so
 *     Hostinger's idle-process killer never fires.
 */
export const prisma = new PrismaClient({
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

process.on('beforeExit', async () => {
  await prisma.$disconnect();
});

import { prisma } from './prisma.js';
import type { PrismaClient } from '@prisma/client';

/**
 * Auto-generate the next per-location slot code (S01, S02, …). The vendor
 * no longer types a code manually — we always assign `S{max+1}` based on
 * existing `S\d+` codes in that location. Pre-existing hand-typed codes
 * (like "A1", "Block-3") don't match the pattern and are ignored, so a
 * location can mix the two safely. The outer `@@unique([locationId, code])`
 * guarantees collision safety.
 */
export const nextSlotCode = async (
  locationId: string,
  tx?: Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>,
): Promise<string> => {
  const client: any = tx ?? prisma;
  const existing: Array<{ code: string }> = await client.slot.findMany({
    where:  { locationId, code: { startsWith: 'S' } },
    select: { code: true },
  });
  let max = 0;
  for (const { code } of existing) {
    const m = /^S(\d+)$/.exec(code);
    if (m) {
      const n = Number(m[1]);
      if (n > max) max = n;
    }
  }
  const next = max + 1;
  return `S${next < 10 ? `0${next}` : String(next)}`;
};

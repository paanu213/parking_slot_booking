/**
 * One-off backfill: assign displayId (SP0001, VN0001, …) to every existing row
 * and seed `DisplayIdCounter` with the next available number per prefix.
 *
 * Safe to re-run: skips rows that already have a displayId. The counter is
 * reset from MAX(current numeric suffix) + 1 so new creates pick up correctly.
 *
 *     cd parking_space_backend
 *     npx tsx scripts/backfill-display-ids.ts
 */
import { prisma } from '../src/lib/prisma.js';
import { DISPLAY_ID_PREFIX, formatDisplayId } from '../src/lib/displayId.js';

type EntityKey =
  | 'parkingLocation' | 'vendor' | 'vendorLead' | 'slot'
  | 'booking' | 'payment' | 'qrOrder' | 'qrBatch';

const SIMPLE: { table: EntityKey; prefix: string; label: string }[] = [
  { table: 'parkingLocation', prefix: DISPLAY_ID_PREFIX.SPACE,       label: 'Space'       },
  { table: 'vendor',          prefix: DISPLAY_ID_PREFIX.VENDOR,      label: 'Vendor'      },
  { table: 'vendorLead',      prefix: DISPLAY_ID_PREFIX.VENDOR_LEAD, label: 'VendorLead'  },
  { table: 'slot',            prefix: DISPLAY_ID_PREFIX.SLOT,        label: 'Slot'        },
  { table: 'booking',         prefix: DISPLAY_ID_PREFIX.BOOKING,     label: 'Booking'     },
  { table: 'payment',         prefix: DISPLAY_ID_PREFIX.PAYMENT,     label: 'Payment'     },
  { table: 'qrOrder',         prefix: DISPLAY_ID_PREFIX.QR_ORDER,    label: 'QrOrder'     },
  { table: 'qrBatch',         prefix: DISPLAY_ID_PREFIX.QR_BATCH,    label: 'QrBatch'     },
];

const backfillTable = async (table: EntityKey, prefix: string, label: string) => {
  const client = (prisma as any)[table];
  const rows: Array<{ id: string; displayId: string | null; createdAt: Date }> =
    await client.findMany({
      select: { id: true, displayId: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });

  let seq = 1;
  let assigned = 0;
  const used = new Set<string>();
  for (const r of rows) {
    if (r.displayId) {
      used.add(r.displayId);
      const match = r.displayId.match(/\d+$/);
      if (match) seq = Math.max(seq, Number(match[0]) + 1);
    }
  }

  for (const r of rows) {
    if (r.displayId) continue;
    let candidate: string;
    do {
      candidate = formatDisplayId(prefix, seq++);
    } while (used.has(candidate));
    await client.update({ where: { id: r.id }, data: { displayId: candidate } });
    used.add(candidate);
    assigned++;
  }
  console.log(`  ${label.padEnd(12)} ${rows.length} rows · ${assigned} newly assigned · next=${prefix}${String(seq).padStart(4, '0')}`);

  // Seed the counter so future creates pick up from the right place.
  await prisma.displayIdCounter.upsert({
    where:  { prefix },
    update: { nextSeq: seq },
    create: { prefix, nextSeq: seq },
  });
};

/** User is a single table but two prefixes (AD for admin/sub-admin, CU for everyone else). */
const backfillUsers = async () => {
  const rows = await prisma.user.findMany({
    select: { id: true, displayId: true, role: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });

  const counters: Record<string, number> = { AD: 1, CU: 1 };
  const used: Record<string, Set<string>> = { AD: new Set(), CU: new Set() };
  for (const u of rows) {
    if (u.displayId) {
      const p = u.displayId.slice(0, 2);
      if (p === 'AD' || p === 'CU') {
        used[p].add(u.displayId);
        const match = u.displayId.match(/\d+$/);
        if (match) counters[p] = Math.max(counters[p], Number(match[0]) + 1);
      }
    }
  }

  let assignedAd = 0, assignedCu = 0;
  for (const u of rows) {
    if (u.displayId) continue;
    const p = (u.role === 'ADMIN' || u.role === 'SUB_ADMIN') ? 'AD' : 'CU';
    let candidate: string;
    do {
      candidate = formatDisplayId(p, counters[p]++);
    } while (used[p].has(candidate));
    await prisma.user.update({ where: { id: u.id }, data: { displayId: candidate } });
    used[p].add(candidate);
    if (p === 'AD') assignedAd++; else assignedCu++;
  }
  console.log(`  ${'Admin'.padEnd(12)} ${assignedAd} newly assigned · next=AD${String(counters.AD).padStart(4, '0')}`);
  console.log(`  ${'Customer'.padEnd(12)} ${assignedCu} newly assigned · next=CU${String(counters.CU).padStart(4, '0')}`);

  for (const p of ['AD', 'CU'] as const) {
    await prisma.displayIdCounter.upsert({
      where:  { prefix: p },
      update: { nextSeq: counters[p] },
      create: { prefix: p, nextSeq: counters[p] },
    });
  }
};

const main = async () => {
  console.log('Backfilling display IDs…\n');
  await backfillUsers();
  for (const { table, prefix, label } of SIMPLE) {
    await backfillTable(table, prefix, label);
  }
  console.log('\nDone.');
};

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());

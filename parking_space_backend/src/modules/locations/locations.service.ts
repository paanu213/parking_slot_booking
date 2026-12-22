/**
 * Locations service — public (customer-facing) parking-space search, detail,
 * and availability.
 */
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { BadRequest, NotFound } from '../../lib/http.js';
import { cachedRead } from '../../lib/readCache.js';
import type { SearchInput } from './locations.schema.js';

// Public lists are read-mostly and change only when admin approves/edits a
// space (reflected within the TTL). Caching them cuts repeated MySQL load on
// the busiest customer endpoints. Availability is NOT cached (separate, live).
const PUBLIC_LIST_TTL_MS = 60_000;

/**
 * Customers must only see spaces that are truly bookable:
 *  - approvalStatus APPROVED  → admin's gate
 *  - isActive                 → vendor's publish/unpublish toggle
 *  - vendor.status APPROVED   → vendor not deactivated/suspended by admin
 *  - at least one ACTIVE slot → nothing to book otherwise
 * Deactivating the vendor OR the space OR all its slots hides it from customers.
 */
const publicLocationFilter: Prisma.ParkingLocationWhereInput = {
  isActive:       true,
  approvalStatus: 'APPROVED',
  vendor:         { status: 'APPROVED' },
  slots:          { some: { status: 'ACTIVE' } },
};

export const searchLocations = (input: SearchInput) =>
  cachedRead(`locations:search:${JSON.stringify(input)}`, () => runSearch(input), PUBLIC_LIST_TTL_MS);

const runSearch = async (input: SearchInput) => {
  const { q, city, area, page, pageSize } = input;

  const where: Prisma.ParkingLocationWhereInput = {
    ...publicLocationFilter,
    ...(city ? { city: { equals: city } } : {}),
    ...(area ? { area: { contains: area } } : {}),
    ...(q
      ? {
          OR: [
            { name:        { contains: q } },
            { addressLine: { contains: q } },
            { city:        { contains: q } },
            { area:        { contains: q } },
          ],
        }
      : {}),
  };

  // Areas list — within the current city scope (ignoring the area filter itself
  // so picking an area doesn't shrink the dropdown).
  const areasWhere: Prisma.ParkingLocationWhereInput = {
    ...publicLocationFilter,
    ...(city ? { city: { equals: city } } : {}),
    area: { not: null },
  };

  const [items, total] = await Promise.all([
    prisma.parkingLocation.findMany({
      where,
      // Only what a search card shows (smaller response, less MySQL I/O).
      select: {
        id: true, displayId: true, name: true, addressLine: true, area: true, city: true, state: true, pincode: true,
        images: { take: 1, orderBy: { sortOrder: 'asc' }, select: { url: true } },
        // All active slots (light fields) — the card derives min price + the set
        // of vehicle types (2W/4W/Heavy) available at this space from these.
        slots:  { where: { status: 'ACTIVE' }, select: { vehicleType: true, hourlyPrice: true } },
      },
      skip:    (page - 1) * pageSize,
      take:    pageSize,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.parkingLocation.count({ where }),
  ]);

  // Dedup in JS — Prisma `distinct + orderBy + select` has surfaced MySQL engine
  // quirks. Wrapped so an areas failure can't take down the spaces grid.
  let areas: string[] = [];
  try {
    const rows = await prisma.parkingLocation.findMany({ where: areasWhere, select: { area: true } });
    areas = [
      ...new Set(rows.map((row) => row.area).filter((a): a is string => Boolean(a && a.trim()))),
    ].sort();
  } catch {
    areas = [];
  }

  return { items, total, page, pageSize, areas };
};

/**
 * Cities that currently have bookable spaces, ordered by how many spaces each
 * has (most first) — used to populate the customer city filters dynamically, so
 * options always match real stored values and the busiest cities lead the list.
 * Counted in JS (Prisma groupBy + _count orderBy has surfaced MySQL engine
 * quirks on this host — same reason the areas list is de-duped in JS).
 */
export const listCities = (): Promise<string[]> =>
  cachedRead('locations:cities', runListCities, PUBLIC_LIST_TTL_MS);

const runListCities = async (): Promise<string[]> => {
  const rows = await prisma.parkingLocation.findMany({
    where: publicLocationFilter,
    select: { city: true },
  });
  const counts = new Map<string, number>();
  for (const r of rows) {
    const c = r.city?.trim();
    if (!c) continue;
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) // count desc, then A→Z for ties
    .map(([city]) => city);
};

export const getLocation = async (id: string) => {
  const location = await prisma.parkingLocation.findFirst({
    where: { id, ...publicLocationFilter },
    include: {
      images: { orderBy: { sortOrder: 'asc' } },
      slots:  { where: { status: 'ACTIVE' }, orderBy: { code: 'asc' } },
      vendor: { select: { businessName: true, contactPhone: true } },
      // Dynamic amenities for the detail page (only what this space actually has).
      amenities: { include: { amenity: true } },
    },
  });
  if (!location) throw NotFound('Location not found');
  return location;
};

export const getAvailability = async (id: string, startAt: Date, endAt: Date) => {
  if (endAt <= startAt) throw BadRequest('endAt must be after startAt');

  // Ensure the location itself is publicly visible before exposing its slots.
  const location = await prisma.parkingLocation.findFirst({
    where:  { id, ...publicLocationFilter },
    select: { id: true },
  });
  if (!location) throw NotFound('Location not found');

  const slots = await prisma.slot.findMany({
    where: { locationId: location.id, status: 'ACTIVE' },
    include: {
      bookings: {
        where: {
          status:  { in: ['PENDING_PAYMENT', 'CONFIRMED'] },
          startAt: { lt: endAt },
          endAt:   { gt: startAt },
        },
        select: { id: true },
      },
    },
  });

  return slots.map((s) => ({
    id:          s.id,
    code:        s.code,
    vehicleType: s.vehicleType,
    hourlyPrice: Number(s.hourlyPrice),
    available:   s.bookings.length === 0,
  }));
};

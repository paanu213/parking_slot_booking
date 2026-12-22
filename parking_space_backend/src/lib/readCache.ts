/**
 * Generic in-memory read cache for hot, read-mostly queries.
 *
 * Same shape as `settingsCache` but for arbitrary keyed reads (public lists,
 * dashboard aggregates). Every cached read avoided is one fewer round trip to
 * the Hostinger MySQL instance, which shares the plan's IOPS/CPU budget with the
 * API process — so this directly lowers DB load.
 *
 * - A value is reused for at most `ttlMs`.
 * - Concurrent first reads for the same key share a single underlying query
 *   (the "in-flight" map), so a burst of requests can't stampede the database.
 * - Call `invalidate(key)` / `invalidatePrefix(prefix)` after a write when you
 *   want the change to show immediately; otherwise it shows within the TTL.
 *
 * This is a per-process cache. With multiple app processes each keeps its own
 * copy, so a value may be up to `ttlMs` stale on sibling processes. That is
 * acceptable for the public lists and stats cached here.
 */
const store = new Map<string, { value: unknown; expires: number }>();
const inFlight = new Map<string, Promise<unknown>>();

export const cachedRead = async <T>(
  key: string,
  load: () => Promise<T>,
  ttlMs: number,
): Promise<T> => {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;

  const pending = inFlight.get(key);
  if (pending) return pending as Promise<T>;

  const p = load()
    .then((value) => {
      store.set(key, { value, expires: Date.now() + ttlMs });
      return value;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
};

export const invalidate = (key: string) => {
  store.delete(key);
};

/** Drop every cached entry whose key starts with `prefix` (e.g. "locations:"). */
export const invalidatePrefix = (prefix: string) => {
  for (const k of store.keys()) {
    if (k.startsWith(prefix)) store.delete(k);
  }
};

// Periodically evict expired entries so keys for one-off filter combinations
// (e.g. a rare search query) can't accumulate in the Map over long uptime.
// `unref()` so this never keeps the process alive on its own.
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of store) {
    if (v.expires <= now) store.delete(k);
  }
}, 5 * 60 * 1000).unref();

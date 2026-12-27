const DEFAULT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 256;
const MAX_ENTRY_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_BYTES = 16 * 1024 * 1024;

interface CacheEntry {
  value: unknown;
  expiresAt: number;
  bytes: number;
}

const cache = new Map<string, CacheEntry>();
let cacheBytes = 0;

function remove(key: string): void {
  const entry = cache.get(key);
  if (!entry) {
    return;
  }
  cache.delete(key);
  cacheBytes -= entry.bytes;
}

function pruneExpired(now: number): void {
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= now) {
      remove(key);
    }
  }
}

/**
 * Process-local cache for published, non-sensitive payloads. Values live for
 * up to 30 days or until an admin mutation invalidates their namespace. Loads
 * are synchronous so a publication cannot race an in-flight stale insertion.
 * Errors and nullish values are never cached.
 */
export function getCachedPublished<T>(key: string, loader: () => T): T {
  const now = Date.now();
  pruneExpired(now);
  const existing = cache.get(key);
  if (existing) {
    // Refresh insertion order so eviction is least-recently-used.
    cache.delete(key);
    cache.set(key, existing);
    return existing.value as T;
  }

  const value = loader();
  if (value === null || value === undefined) {
    return value;
  }

  let bytes: number;
  try {
    bytes = Buffer.byteLength(JSON.stringify(value), 'utf8');
  } catch {
    return value;
  }
  if (bytes > MAX_ENTRY_BYTES) {
    return value;
  }

  while (cache.size >= MAX_ENTRIES || cacheBytes + bytes > MAX_TOTAL_BYTES) {
    const oldest = cache.keys().next().value as string | undefined;
    if (!oldest) {
      break;
    }
    remove(oldest);
  }

  cache.set(key, { value, bytes, expiresAt: now + DEFAULT_TTL_MS });
  cacheBytes += bytes;
  return value;
}

/** Evict one published payload or every key under a cache namespace prefix. */
export function invalidatePublishedCache(prefix: string): void {
  for (const key of cache.keys()) {
    if (key === prefix || key.startsWith(prefix)) {
      remove(key);
    }
  }
}

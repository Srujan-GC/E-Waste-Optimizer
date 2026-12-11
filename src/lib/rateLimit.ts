type RateLimitEntry = {
  count: number;
  resetAt: number;
};

const MAX_BUCKETS = 5000;
const globalRateStore = globalThis as unknown as {
  __ewasteRateLimitMap?: Map<string, RateLimitEntry>;
};

function getStore(): Map<string, RateLimitEntry> {
  if (!globalRateStore.__ewasteRateLimitMap) {
    globalRateStore.__ewasteRateLimitMap = new Map();
  }
  return globalRateStore.__ewasteRateLimitMap;
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now()
): { allowed: boolean; remaining: number; resetAt: number } {
  const store = getStore();
  if (store.size > MAX_BUCKETS) {
    for (const [entryKey, entry] of store.entries()) {
      if (entry.resetAt <= now) {
        store.delete(entryKey);
      }
    }
    if (store.size > MAX_BUCKETS) {
      store.clear();
    }
  }

  const current = store.get(key);
  if (!current || current.resetAt <= now) {
    const next: RateLimitEntry = { count: 1, resetAt: now + windowMs };
    store.set(key, next);
    return { allowed: true, remaining: Math.max(0, limit - 1), resetAt: next.resetAt };
  }

  if (current.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: current.resetAt };
  }

  current.count += 1;
  store.set(key, current);
  return {
    allowed: true,
    remaining: Math.max(0, limit - current.count),
    resetAt: current.resetAt,
  };
}

'use client';

interface CacheEntry<T> {
  data: T;
  ts: number;
  userId: string;
}

const DEFAULT_TTL_MS = 30_000;
const store = new Map<string, CacheEntry<any>>();

/**
 * Per-user in-memory CRM cache (SWR-style).
 * Never stores passwords, MFA secrets, or session tokens.
 * Scoped by userId to prevent cross-user leakage.
 */
export function getCrmCache<T>(key: string, userId: string, ttlMs = DEFAULT_TTL_MS): { data: T; isStale: boolean } | null {
  if (!userId) return null;
  const scopedKey = `${userId}::${key}`;
  const entry = store.get(scopedKey);
  if (!entry || entry.userId !== userId) return null;
  const age = Date.now() - entry.ts;
  return {
    data: entry.data as T,
    isStale: age > ttlMs,
  };
}

export function setCrmCache<T>(key: string, userId: string, data: T): void {
  if (!userId) return;
  const scopedKey = `${userId}::${key}`;
  store.set(scopedKey, { data, ts: Date.now(), userId });
}

export function invalidateCrmCache(prefix?: string): void {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of Array.from(store.keys())) {
    if (key.includes(`::${prefix}`)) {
      store.delete(key);
    }
  }
}

export function clearUserCrmCache(userId?: string): void {
  if (!userId) {
    store.clear();
    return;
  }
  for (const key of Array.from(store.keys())) {
    if (key.startsWith(`${userId}::`)) {
      store.delete(key);
    }
  }
}

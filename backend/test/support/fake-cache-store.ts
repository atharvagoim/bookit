import type { CacheStore } from '../../src/shared/cache.js';

/** In-memory stand-in for Redis: honours expiry, counts calls and can be switched off. */
export class FakeCacheStore implements CacheStore {
  readonly entries = new Map<string, { value: unknown; expiresAt: number }>();
  down = false;
  calls = 0;
  now = 0;

  private check() {
    this.calls++;
    if (this.down) throw new Error('redis unavailable');
  }

  async get(key: string) {
    this.check();
    const entry = this.entries.get(key);
    if (!entry || entry.expiresAt <= this.now) return null;
    // Redis returns a copy, never the object that was stored.
    return structuredClone(entry.value);
  }

  async set(key: string, value: unknown, ttlSeconds: number) {
    this.check();
    this.entries.set(key, {
      value: structuredClone(value),
      expiresAt: this.now + ttlSeconds * 1000,
    });
  }

  async incr(key: string) {
    this.check();
    const next = Number((this.entries.get(key)?.value as number | undefined) ?? 0) + 1;
    this.entries.set(key, { value: next, expiresAt: Number.POSITIVE_INFINITY });
    return next;
  }
}

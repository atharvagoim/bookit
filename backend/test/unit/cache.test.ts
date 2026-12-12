import { describe, expect, it, vi } from 'vitest';
import { cacheKey, RedisCache, type CacheEvent } from '../../src/shared/cache.js';
import { FakeCacheStore } from '../support/fake-cache-store.js';

function setup(options: Partial<ConstructorParameters<typeof RedisCache>[0]> = {}) {
  const store = new FakeCacheStore();
  const events: CacheEvent[] = [];
  const cache = new RedisCache({
    store,
    now: () => store.now,
    onEvent: (e) => events.push(e),
    ...options,
  });
  return { store, cache, events };
}
const loader = (value: unknown = { n: 1 }) => vi.fn(async () => value);
const read = (cache: RedisCache, load: () => Promise<unknown>, params: unknown = { q: 'a' }) =>
  cache.cached('events:list', params, 60, load);

describe('cacheKey', () => {
  it('is namespaced, versioned and includes the generation', () => {
    expect(cacheKey('events:list', 3, { city: 'Pune' })).toMatch(
      /^bookit:v1:events:list:g3:[0-9a-f]{20}$/,
    );
  });

  it('is the same for the same parameters in any order, and differs otherwise', () => {
    const key = (params: unknown) => cacheKey('events:list', 0, params);
    expect(key({ a: 1, b: 2 })).toBe(key({ b: 2, a: 1 }));
    expect(key({ page: 1 })).not.toBe(key({ page: 2 }));
    expect(key({ venue: 'Pune' })).not.toBe(key({ name: 'Pune' }));
  });

  it('keeps search text out of the key', () => {
    expect(cacheKey('events:list', 0, { name: 'private words' })).not.toContain('private');
  });
});

describe('cache-aside', () => {
  it('loads on a miss, then answers from the cache', async () => {
    const { cache, events } = setup();
    const load = loader();
    expect(await read(cache, load)).toEqual({ n: 1 });
    expect(await read(cache, load)).toEqual({ n: 1 });
    expect(load).toHaveBeenCalledTimes(1);
    expect(events.map((e) => e.type)).toEqual(['miss', 'hit']);
    expect(cache.stats()).toEqual({ hits: 1, misses: 1, errors: 0 });
  });

  it('loads again once the entry has expired', async () => {
    const { cache, store } = setup();
    const load = loader();
    await read(cache, load);
    store.now = 59_000;
    await read(cache, load);
    store.now = 61_000;
    await read(cache, load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('does not cache a failure', async () => {
    const { cache } = setup();
    await expect(read(cache, () => Promise.reject(new Error('db')))).rejects.toThrow('db');
    const load = loader();
    await read(cache, load);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('runs one load for many simultaneous requests', async () => {
    const { cache } = setup();
    let release!: (value: unknown) => void;
    const load = vi.fn(() => new Promise((resolve) => (release = resolve)));
    const all = Promise.all(Array.from({ length: 10 }, () => read(cache, load)));
    await vi.waitFor(() => expect(load).toHaveBeenCalled());
    release({ n: 9 });
    expect(await all).toHaveLength(10);
    expect(load).toHaveBeenCalledTimes(1);
  });
});

describe('invalidation', () => {
  it('makes the next read load again, only for that namespace', async () => {
    const { cache } = setup();
    const list = loader();
    const detail = loader();
    await read(cache, list);
    await cache.cached('events:detail:1', {}, 60, detail);

    await cache.invalidate('events:list');
    await read(cache, list);
    await cache.cached('events:detail:1', {}, 60, detail);

    expect(list).toHaveBeenCalledTimes(2);
    expect(detail).toHaveBeenCalledTimes(1);
  });

  it('never serves a value that was read before a change and stored after it', async () => {
    const { cache } = setup();
    let release!: (value: unknown) => void;
    const slow = vi.fn(() => new Promise((resolve) => (release = resolve)));
    const early = read(cache, slow);
    await vi.waitFor(() => expect(slow).toHaveBeenCalled());

    await cache.invalidate('events:list'); // the data changes while the old read is in flight
    release('old');
    await early;

    expect(await read(cache, loader('new'))).toBe('new');
  });
});

describe('when Redis is unavailable', () => {
  it('answers from the loader and counts the error', async () => {
    const { cache, store, events } = setup();
    store.down = true;
    const load = loader();
    expect(await read(cache, load)).toEqual({ n: 1 });
    expect(cache.stats().errors).toBeGreaterThan(0);
    expect(events.some((e) => e.type === 'error')).toBe(true);
  });

  it('gives up on a request that hangs', async () => {
    const store = new FakeCacheStore();
    store.get = () => new Promise(() => undefined);
    const cache = new RedisCache({ store, timeoutMs: 20 });
    expect(await read(cache, loader())).toEqual({ n: 1 });
  });

  it('stops calling Redis for a while after repeated failures, then tries again', async () => {
    const { cache, store } = setup({ failureThreshold: 3, cooldownMs: 30_000 });
    store.down = true;
    for (let i = 0; i < 3; i++) await read(cache, loader());
    const calls = store.calls;
    await read(cache, loader());
    expect(store.calls).toBe(calls);

    store.down = false;
    store.now = 31_000;
    await read(cache, loader());
    expect(store.calls).toBeGreaterThan(calls);
  });

  it('does not serve old data after an invalidation that could not reach Redis', async () => {
    const { cache, store } = setup();
    await read(cache, loader('old'));
    store.down = true;
    await cache.invalidate('events:list');
    store.down = false;
    expect(await read(cache, loader('new'))).toBe('new');
  });
});

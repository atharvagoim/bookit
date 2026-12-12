import { createHash } from 'node:crypto';

/** The only Redis operations the cache needs. Tests use an in-memory fake. */
export interface CacheStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  incr(key: string): Promise<number>;
}

export interface ReadCache {
  cached<T>(
    namespace: string,
    params: unknown,
    ttlSeconds: number,
    load: () => Promise<T>,
  ): Promise<T>;
  /** Call only after the database change has been committed. Never throws. */
  invalidate(...namespaces: string[]): Promise<void>;
}

/** Used when Redis is not configured: every read goes to the database. */
export const noCache: ReadCache = {
  cached: (_namespace, _params, _ttl, load) => load(),
  invalidate: async () => undefined,
};

export interface CacheEvent {
  type: 'hit' | 'miss' | 'error';
  namespace: string;
}

const PREFIX = 'bookit:v1';
const generationKey = (namespace: string) => `${PREFIX}:gen:${namespace}`;

/** JSON with object keys sorted, so the same parameters always give the same text. */
const stable = (value: unknown): string =>
  JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );

/** Parameters are hashed: keys stay short, and search text never appears in them or in logs. */
export const cacheKey = (namespace: string, generation: number, params: unknown): string =>
  `${PREFIX}:${namespace}:g${generation}:${createHash('sha256').update(stable(params)).digest('hex').slice(0, 20)}`;

interface Options {
  store: CacheStore;
  /** A slow Redis must not make requests slower than having no cache. */
  timeoutMs?: number;
  /** After this many failures in a row, Redis is left alone for `cooldownMs`. */
  failureThreshold?: number;
  cooldownMs?: number;
  now?: () => number;
  onEvent?: (event: CacheEvent) => void;
}

const SKIP = Symbol('redis skipped or failed');

export class RedisCache implements ReadCache {
  private readonly inFlight = new Map<string, Promise<unknown>>();
  /** Namespaces whose invalidation did not reach Redis; they are not read until it does. */
  private readonly unconfirmed = new Set<string>();
  private readonly counts = { hits: 0, misses: 0, errors: 0 };
  private failures = 0;
  private openUntil = 0;

  constructor(private readonly options: Options) {}

  stats() {
    return { ...this.counts };
  }

  async cached<T>(
    namespace: string,
    params: unknown,
    ttlSeconds: number,
    load: () => Promise<T>,
  ): Promise<T> {
    if (this.unconfirmed.has(namespace) && !(await this.bump(namespace))) return load();

    // The generation is read before loading: a value loaded before a change is stored under the
    // old generation, where nothing will ever read it.
    const generation = await this.call(namespace, () =>
      this.options.store.get(generationKey(namespace)),
    );
    if (generation === SKIP) return load();
    const key = cacheKey(namespace, Number(generation ?? 0), params);

    const running = this.inFlight.get(key);
    if (running) return running as Promise<T>;

    const work = this.readThrough(namespace, key, ttlSeconds, load);
    this.inFlight.set(key, work);
    try {
      return await work;
    } finally {
      this.inFlight.delete(key);
    }
  }

  async invalidate(...namespaces: string[]): Promise<void> {
    await Promise.all(namespaces.map((namespace) => this.bump(namespace)));
  }

  private async readThrough<T>(
    namespace: string,
    key: string,
    ttlSeconds: number,
    load: () => Promise<T>,
  ): Promise<T> {
    const found = await this.call(namespace, () => this.options.store.get(key));
    if (found !== SKIP && found !== null && found !== undefined) {
      this.record('hits', 'hit', namespace);
      return found as T;
    }
    this.record('misses', 'miss', namespace);
    const value = await load();
    if (found !== SKIP && value !== undefined && value !== null) {
      await this.call(namespace, () => this.options.store.set(key, value, ttlSeconds));
    }
    return value;
  }

  private async bump(namespace: string): Promise<boolean> {
    // Invalidation is attempted even while Redis is being left alone: correctness comes first.
    const result = await this.call(
      namespace,
      () => this.options.store.incr(generationKey(namespace)),
      true,
    );
    if (result === SKIP) this.unconfirmed.add(namespace);
    else this.unconfirmed.delete(namespace);
    return result !== SKIP;
  }

  private record(count: 'hits' | 'misses' | 'errors', type: CacheEvent['type'], namespace: string) {
    this.counts[count]++;
    this.options.onEvent?.({ type, namespace });
  }

  private async call<T>(
    namespace: string,
    operation: () => Promise<T>,
    force = false,
  ): Promise<T | typeof SKIP> {
    const { timeoutMs = 500, failureThreshold = 5, cooldownMs = 30_000 } = this.options;
    const now = (this.options.now ?? Date.now)();
    if (!force && now < this.openUntil) return SKIP;

    let timer: NodeJS.Timeout | undefined;
    try {
      const result = await Promise.race([
        operation(),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error('redis timeout')), timeoutMs);
        }),
      ]);
      this.failures = 0;
      return result;
    } catch {
      this.failures++;
      if (this.failures >= failureThreshold) this.openUntil = now + cooldownMs;
      this.record('errors', 'error', namespace);
      return SKIP;
    } finally {
      clearTimeout(timer);
    }
  }
}

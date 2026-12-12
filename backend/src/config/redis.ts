import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import type { Logger } from 'pino';
import { RedisCache, type ReadCache } from '../shared/cache.js';
import { upstashLimiter, type LimiterFactory } from '../shared/rate-limit.js';
import type { Env } from './env.js';

interface RedisServices {
  cache?: ReadCache;
  limiterFactory?: LimiterFactory;
}

/**
 * The one Redis client of the process, and what is built on it. Returns nothing when Redis is not
 * configured, so the app then behaves as it did without it. The token never leaves this server.
 */
export function createRedis(env: Env, logger: Logger): RedisServices {
  const { UPSTASH_REDIS_REST_URL: url, UPSTASH_REDIS_REST_TOKEN: token } = env;
  if (!url || !token) return {};

  const redis = new Redis({
    url,
    token,
    // One quick retry at most: the database is always there to fall back on.
    retry: { retries: 1, backoff: () => 50 },
    signal: () => AbortSignal.timeout(env.REDIS_TIMEOUT_MS),
    enableTelemetry: false,
  });

  // A running total at info level, so the hit rate can be read from production logs.
  const totals = { hit: 0, miss: 0 };
  const count = (type: 'hit' | 'miss') => {
    totals[type]++;
    if ((totals.hit + totals.miss) % 500 === 0) logger.info({ ...totals }, 'Cache totals');
  };

  const cache = new RedisCache({
    store: {
      get: (key) => redis.get(key),
      set: async (key, value, ttlSeconds) => {
        await redis.set(key, value, { ex: ttlSeconds });
      },
      incr: (key) => redis.incr(key),
    },
    timeoutMs: env.REDIS_TIMEOUT_MS,
    onEvent: ({ type, namespace }) => {
      if (type === 'error') logger.warn({ namespace }, 'Cache unavailable: using the database');
      else {
        count(type);
        logger.debug({ namespace, cache: type }, 'Cache lookup');
      }
    },
  });

  const limiterFactory: LimiterFactory = (name, max, windowSeconds) =>
    upstashLimiter(
      new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(max, `${windowSeconds} s`),
        prefix: `bookit:v1:ratelimit:${name}`,
        timeout: env.REDIS_TIMEOUT_MS,
        analytics: false,
      }),
    );

  return { cache, limiterFactory };
}

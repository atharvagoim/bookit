import type { RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

export interface LimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  /** When the window resets, in milliseconds since the epoch. */
  reset: number;
}

export interface Limiter {
  limit(key: string): Promise<LimitResult>;
}

/** Builds the shared (Redis) limiter for one rule. */
export type LimiterFactory = (name: string, max: number, windowSeconds: number) => Limiter;

interface Options {
  name: string;
  max: number;
  windowSeconds: number;
  /** Absent when Redis is not configured. */
  remote?: Limiter;
  timeoutMs?: number;
  onFallback?: (name: string) => void;
}

const BODY = { error: { code: 'RATE_LIMITED', message: 'Too many requests. Try again shortly' } };

/**
 * Failure policy, the same for every rule: if Redis cannot answer, the limit is enforced by this
 * server on its own. Protection is never switched off, and an outage never locks everyone out.
 * Signed-in callers are counted by account, others by network address.
 */
export function rateLimiter({
  name,
  max,
  windowSeconds,
  remote,
  timeoutMs = 500,
  onFallback,
}: Options): RequestHandler {
  const keyOf = (req: Parameters<RequestHandler>[0]) =>
    req.user ? `user:${req.user.id}` : `ip:${ipKeyGenerator(req.ip ?? '0.0.0.0')}`;

  const local = rateLimit({
    windowMs: windowSeconds * 1000,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: keyOf,
    message: BODY,
  });
  if (!remote) return local;

  return async (req, res, next) => {
    let result: LimitResult;
    let timer: NodeJS.Timeout | undefined;
    try {
      result = await Promise.race([
        remote.limit(keyOf(req)),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error('rate limit timeout')), timeoutMs);
        }),
      ]);
    } catch {
      onFallback?.(name);
      return local(req, res, next);
    } finally {
      clearTimeout(timer);
    }

    const seconds = Math.max(0, Math.ceil((result.reset - Date.now()) / 1000));
    res.set('RateLimit-Policy', `"${name}";q=${result.limit};w=${windowSeconds}`);
    res.set('RateLimit', `"${name}";r=${result.remaining};t=${seconds}`);
    if (result.success) return next();
    res.set('Retry-After', String(Math.max(1, seconds)));
    res.status(429).json(BODY);
  };
}

interface RatelimitLike {
  limit(key: string): Promise<LimitResult & { reason?: string }>;
}

/** Adapts `@upstash/ratelimit`, which otherwise allows a request when Redis is too slow. */
export const upstashLimiter = (ratelimit: RatelimitLike): Limiter => ({
  async limit(key) {
    const { success, limit, remaining, reset, reason } = await ratelimit.limit(key);
    if (reason === 'timeout') throw new Error('rate limit timeout');
    return { success, limit, remaining, reset };
  },
});

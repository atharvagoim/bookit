import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import {
  rateLimiter,
  upstashLimiter,
  type Limiter,
  type LimitResult,
} from '../../src/shared/rate-limit.js';

/** A counting stand-in for the Redis limiter. */
function fakeRemote(max: number) {
  const counts = new Map<string, number>();
  const limit = vi.fn(async (key: string): Promise<LimitResult> => {
    const used = (counts.get(key) ?? 0) + 1;
    counts.set(key, used);
    return {
      success: used <= max,
      limit: max,
      remaining: Math.max(0, max - used),
      reset: Date.now() + 30_000,
    };
  });
  return { limit, counts };
}

function app(
  remote: Limiter | undefined,
  options: { max?: number; userId?: boolean; onFallback?: () => void; timeoutMs?: number } = {},
) {
  const server = express();
  if (options.userId) {
    server.use((req, _res, next) => {
      req.user = {
        id: String(req.get('x-test-user')),
        name: 'n',
        email: 'e@x.test',
        role: 'customer',
      };
      next();
    });
  }
  server.use(
    rateLimiter({ name: 'probe', max: options.max ?? 2, windowSeconds: 60, remote, ...options }),
  );
  server.get('/', (_req, res) => {
    res.send('ok');
  });
  return server;
}

describe('rateLimiter', () => {
  it('allows requests under the limit and answers 429 over it, with headers', async () => {
    const server = app(fakeRemote(2));
    const first = await request(server).get('/');
    expect(first.status).toBe(200);
    expect(first.headers['ratelimit-policy']).toContain('q=2');
    await request(server).get('/');
    const third = await request(server).get('/');
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('RATE_LIMITED');
    expect(Number(third.headers['retry-after'])).toBeGreaterThan(0);
    expect(third.headers['ratelimit']).toContain('r=0');
  });

  it('gives each signed-in user their own bucket, named after the limiter', async () => {
    const remote = fakeRemote(1);
    const server = app(remote, { userId: true });
    expect((await request(server).get('/').set('x-test-user', 'a')).status).toBe(200);
    expect((await request(server).get('/').set('x-test-user', 'b')).status).toBe(200);
    expect((await request(server).get('/').set('x-test-user', 'a')).status).toBe(429);
    expect([...remote.counts.keys()]).toEqual(['user:a', 'user:b']);
  });

  it('uses the client address when nobody is signed in, never a header the client sends', async () => {
    const remote = fakeRemote(5);
    await request(app(remote)).get('/').set('x-user-id', 'someone-else');
    expect(remote.limit.mock.calls[0]![0]).toMatch(/^ip:/);
  });

  it('keeps limiting on this server when Redis fails, rather than letting everything through', async () => {
    const onFallback = vi.fn();
    const broken: Limiter = { limit: () => Promise.reject(new Error('redis down')) };
    const server = app(broken, { onFallback });
    const statuses = [];
    for (let i = 0; i < 3; i++) statuses.push((await request(server).get('/')).status);
    expect(statuses).toEqual([200, 200, 429]);
    expect(onFallback).toHaveBeenCalled();
  });

  it('falls back too when Redis does not answer in time', async () => {
    const hanging: Limiter = { limit: () => new Promise(() => undefined) };
    const server = app(hanging, { max: 1, timeoutMs: 20 });
    expect((await request(server).get('/')).status).toBe(200);
    expect((await request(server).get('/')).status).toBe(429);
  });

  it('limits locally when Redis is not configured', async () => {
    const server = app(undefined, { max: 1 });
    expect((await request(server).get('/')).status).toBe(200);
    expect((await request(server).get('/')).status).toBe(429);
  });
});

describe('upstashLimiter', () => {
  it('treats the library’s "allowed because it timed out" as a failure', async () => {
    const ratelimit = {
      limit: async () => ({
        success: true,
        limit: 5,
        remaining: 0,
        reset: 0,
        reason: 'timeout' as const,
      }),
    };
    await expect(upstashLimiter(ratelimit).limit('ip:1')).rejects.toThrow(/timeout/i);
  });

  it('passes a real answer through', async () => {
    const ratelimit = {
      limit: async () => ({ success: false, limit: 5, remaining: 0, reset: 123 }),
    };
    await expect(upstashLimiter(ratelimit).limit('ip:1')).resolves.toEqual({
      success: false,
      limit: 5,
      remaining: 0,
      reset: 123,
    });
  });
});

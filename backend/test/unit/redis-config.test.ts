import express from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env.js';
import { createRedis } from '../../src/config/redis.js';
import { rateLimiter } from '../../src/shared/rate-limit.js';

const base = {
  DATABASE_URL: 'postgres://user:pw@localhost:5432/db',
  SUPABASE_URL: 'https://abc.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'publishable',
};
/** Nothing listens here, so the real client fails the way it would in an outage. */
const unreachable = {
  ...base,
  UPSTASH_REDIS_REST_URL: 'https://127.0.0.1:1',
  UPSTASH_REDIS_REST_TOKEN: 'secret-token',
  REDIS_TIMEOUT_MS: '200',
};

function logger() {
  const lines: string[] = [];
  return { lines, log: pino({ level: 'debug' }, { write: (line: string) => lines.push(line) }) };
}

describe('createRedis', () => {
  it('provides nothing when Redis is not configured', () => {
    expect(createRedis(loadEnv(base), logger().log)).toEqual({});
  });

  it('serves reads from the loader when the real client cannot connect, without logging secrets', async () => {
    const { lines, log } = logger();
    const { cache } = createRedis(loadEnv(unreachable), log);
    await expect(cache!.cached('events:list', { a: 1 }, 60, async () => 'from db')).resolves.toBe(
      'from db',
    );
    await expect(cache!.invalidate('events:list')).resolves.toBeUndefined();
    expect(lines.join('')).toContain('events:list');
    expect(lines.join('')).not.toContain('secret-token');
  });

  it('keeps rate limiting when the real client cannot connect', async () => {
    const { limiterFactory } = createRedis(loadEnv(unreachable), logger().log);
    const app = express();
    app.use(
      rateLimiter({
        name: 'x',
        max: 1,
        windowSeconds: 60,
        remote: limiterFactory!('x', 1, 60),
        timeoutMs: 300,
      }),
    );
    app.get('/', (_req, res) => {
      res.send('ok');
    });
    expect((await request(app).get('/')).status).toBe(200);
    expect((await request(app).get('/')).status).toBe(429);
  });
});

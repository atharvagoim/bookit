// Live check of Upstash Redis: `npm run redis:check -w backend`.
// Writes short-lived test keys and prints PASS or FAIL with round-trip times. Never prints the token.
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;
if (!url || !token) {
  console.log('SKIPPED: UPSTASH_REDIS_REST_URL and _TOKEN are not set in backend/.env');
  process.exit(0);
}

const redis = new Redis({ url, token, retry: false, enableTelemetry: false });
const key = `bookit:v1:check:${Date.now()}`;

async function check(name: string, run: () => Promise<boolean>) {
  const start = performance.now();
  let ok = false;
  try {
    ok = await run();
  } catch {
    ok = false;
  }
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} (${Math.round(performance.now() - start)} ms)`);
  return ok;
}

const results = [
  await check('write and read with expiry', async () => {
    await redis.set(key, { ok: true }, { ex: 30 });
    return (await redis.get<{ ok: boolean }>(key))?.ok === true;
  }),
  await check('generation counter', async () => (await redis.incr(`${key}:gen`)) === 1),
  await check('rate limiter', async () => {
    const limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(1, '30 s'),
      prefix: key,
    });
    const first = await limiter.limit('check');
    const second = await limiter.limit('check');
    return first.success && !second.success;
  }),
];
await redis.del(key, `${key}:gen`).catch(() => undefined);
process.exit(results.every(Boolean) ? 0 : 1);

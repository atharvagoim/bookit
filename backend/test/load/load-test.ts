/**
 * `npm run load-test -w backend` — USERS people browse, then all rush to book one event.
 * Runs the real app over HTTP against the local `_e2e` database, which it wipes first. The load
 * generator shares the machine (and process) with the API, so the figures are a floor for
 * comparing changes, not a measure of production capacity.
 */
import type { AddressInfo } from 'node:net';
import pg from 'pg';
import { pino } from 'pino';
import { createApp } from '../../src/app.js';
import { createDatabase } from '../../src/db/client.js';
import { createSupabaseTokenVerifier } from '../../src/modules/auth/token-verifier.js';
import { RedisCache } from '../../src/shared/cache.js';
import { appUrl, resetDatabase } from '../support/database.js';
import { FakeCacheStore } from '../support/fake-cache-store.js';
import {
  LocalAuthProvider,
  signToken,
  TEST_JWT_SECRET,
  TEST_SUPABASE_URL,
} from '../support/local-auth-provider.js';

const USERS = Number(process.env.USERS ?? 10_000);
const BROWSE = Number(process.env.BROWSE ?? 5_000);
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 500);
const SEATS = Number(process.env.SEATS ?? 1_000);
const url =
  process.env.E2E_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/tickets_e2e';

await resetDatabase(url);
const owner = new pg.Pool({ connectionString: url, max: 4 });
const { rows: users } = await owner.query<{ id: string }>(
  `INSERT INTO auth.users (id, email, raw_user_meta_data)
   SELECT gen_random_uuid(), 'load' || g || '@example.test', '{"name":"Load"}'::jsonb
   FROM generate_series(1, $1) g RETURNING id`,
  [USERS],
);
await owner.query(`INSERT INTO events
  (event_code, name, venue, category, event_date, ticket_price, total_seats, available_seats)
  SELECT 'LOAD-' || g, 'Load Event ' || g, 'Hall, Pune', 'concert',
    now() + (g || ' days')::interval, 100, 500, 500 FROM generate_series(1, 200) g`);
const {
  rows: [hot],
} = await owner.query<{ id: string }>(
  `INSERT INTO events (event_code, name, venue, category, event_date, ticket_price, total_seats, available_seats)
   VALUES ('HOT', 'The Big Night', 'Stadium, Mumbai', 'concert', now() + interval '30 days', 500, $1, $1)
   RETURNING id`,
  [SEATS],
);
const tokens = await Promise.all(users.map((u) => signToken(u.id)));

// The same knobs as the server, so settings can be compared.
const POOL = Number(process.env.POOL ?? 10);
const AUTH_CACHE = Number(process.env.AUTH_CACHE ?? 10);
/** CACHE=memory stands in for Redis without its network round trip. */
const CACHE = process.env.CACHE === 'memory';
const { db, pool } = createDatabase(appUrl(url), false, {
  max: POOL,
  connectTimeoutMs: 30_000,
  lockTimeoutMs: 30_000,
});
const app = createApp({
  db,
  logger: pino({ level: 'silent' }),
  corsOrigins: [],
  authCacheSeconds: AUTH_CACHE,
  cache: CACHE ? new RedisCache({ store: new FakeCacheStore() }) : undefined,
  authProvider: new LocalAuthProvider(owner),
  tokenVerifier: createSupabaseTokenVerifier({
    supabaseUrl: TEST_SUPABASE_URL,
    jwtSecret: TEST_JWT_SECRET,
  }),
  // Everything here comes from one address, so limits are lifted for the measurement.
  rateLimits: { general: 1e9, auth: 1e9, ai: 1e9, search: 1e9, book: 1e9 },
});
const server = app.listen({ port: 0, backlog: 2048 });
console.log(
  `settings: users ${USERS}, concurrency ${CONCURRENCY}, pool ${POOL}, auth cache ${AUTH_CACHE}s, event cache ${CACHE ? 'in memory' : 'off'}`,
);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

async function phase(name: string, total: number, request: (i: number) => [string, RequestInit]) {
  const times: number[] = [];
  const statuses: Record<string, number> = {};
  let next = 0;
  const started = performance.now();
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < total) {
        const [path, init] = request(next++);
        const start = performance.now();
        let status = 'failed';
        try {
          const res = await fetch(base + path, { ...init, signal: AbortSignal.timeout(60_000) });
          await res.arrayBuffer();
          status = String(res.status);
        } catch (error) {
          const cause = (error as { cause?: { code?: string } }).cause?.code;
          status = `failed:${cause ?? (error as Error).name}`;
        }
        times.push(performance.now() - start);
        statuses[status] = (statuses[status] ?? 0) + 1;
      }
    }),
  );
  const seconds = (performance.now() - started) / 1000;
  times.sort((a, b) => a - b);
  const at = (p: number) => Math.round(times[Math.floor((times.length - 1) * p)] ?? 0);
  console.log(
    `${name}: ${total} requests in ${seconds.toFixed(1)}s = ${Math.round(total / seconds)}/s | ` +
      `ms p50 ${at(0.5)} p95 ${at(0.95)} p99 ${at(0.99)} | ${JSON.stringify(statuses)}`,
  );
}

const auth = (i: number) => ({ Authorization: `Bearer ${tokens[i % USERS]}` });
await phase('browse', BROWSE, (i) => [
  i % 2 ? `/api/events/${hot!.id}` : `/api/events/search?page=${(i % 5) + 1}`,
  { headers: auth(i) },
]);
await phase('rush  ', USERS, (i) => [
  `/api/events/${hot!.id}/book`,
  {
    method: 'POST',
    headers: { ...auth(i), 'Content-Type': 'application/json' },
    body: JSON.stringify({ tickets: 1 }),
  },
]);

const {
  rows: [check],
} = await owner.query<{ left: number; sold: number }>(
  `SELECT e.available_seats AS left, coalesce(sum(b.tickets), 0)::int AS sold
   FROM events e LEFT JOIN bookings b ON b.event_id = e.id AND b.status = 'confirmed'
   WHERE e.id = $1 GROUP BY e.id`,
  [hot!.id],
);
const correct = check!.sold === Math.min(SEATS, USERS) && check!.left === SEATS - check!.sold;
console.log(
  `integrity: ${check!.sold} sold, ${check!.left} left — ${correct ? 'CORRECT' : 'WRONG'}`,
);

server.close();
await Promise.all([pool.end(), owner.end()]);
process.exit(correct ? 0 : 1);

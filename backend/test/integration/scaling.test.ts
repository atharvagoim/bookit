import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase } from '../../src/db/client.js';
import { appUrl } from '../support/database.js';
import { createHarness } from '../support/harness.js';

let offset = 0;
const impatient = createDatabase(appUrl(), false, { lockTimeoutMs: 300 });
const h = createHarness({
  clock: () => new Date(Date.now() + offset),
  authCacheSeconds: 10,
  db: impatient.db,
});
const tiny = createDatabase(appUrl(), false, { max: 1, connectTimeoutMs: 200 });
const crowded = createHarness({ db: tiny.db });
afterAll(async () => {
  await Promise.all([h.close(), crowded.close(), tiny.pool.end(), impatient.pool.end()]);
});
beforeEach(async () => {
  offset = 0;
  await h.truncate();
});

const rename = (id: string, name: string) =>
  h.owner.query('UPDATE profiles SET name = $2 WHERE id = $1', [id, name]);
const setRole = (id: string, role: string) =>
  h.owner.query('UPDATE profiles SET role = $2 WHERE id = $1', [id, role]);

describe('who is asking, without a query every time', () => {
  const nameSeen = async (auth: object) =>
    (
      await h
        .api()
        .get('/api/bookings/me')
        .set(auth as Record<string, string>)
    ).status;

  it('remembers a customer for a few seconds, then asks again', async () => {
    const user = await h.createUser();
    expect(await nameSeen(user.auth)).toBe(200);
    await h.owner.query('DELETE FROM auth.users WHERE id = $1', [user.id]);
    expect(await nameSeen(user.auth)).toBe(200);
    offset = 11_000;
    expect(await nameSeen(user.auth)).toBe(401);
  });

  it('never remembers an admin, so removing the role works at once', async () => {
    const admin = await h.createUser('admin');
    const listing = () => h.api().get('/api/admin/events').set(admin.auth);
    expect((await listing()).status).toBe(200);
    await setRole(admin.id, 'customer');
    expect((await listing()).status).toBe(403);
  });

  it('always reads the account afresh for /api/auth/me', async () => {
    const user = await h.createUser();
    await h.api().get('/api/auth/me').set(user.auth);
    await rename(user.id, 'Renamed');
    await setRole(user.id, 'admin');
    const res = await h.api().get('/api/auth/me').set(user.auth);
    expect(res.body.data).toMatchObject({ name: 'Renamed', role: 'admin' });
  });
});

describe('when the system is busy', () => {
  it('answers 503 BUSY quickly instead of queueing behind a locked event', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    const blocker = new pg.Client({
      connectionString:
        process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/tickets_test',
    });
    await blocker.connect();
    await blocker.query('BEGIN');
    await blocker.query('SELECT 1 FROM events WHERE id = $1 FOR UPDATE', [event.id]);
    const book = () =>
      h.api().post(`/api/events/${event.id}/book`).set(user.auth).send({ tickets: 1 });

    const busy = await book();
    expect(busy.status).toBe(503);
    expect(busy.body.error.code).toBe('BUSY');
    expect(busy.headers['retry-after']).toBeDefined();
    expect(await h.bookingCount(event.id)).toBe(0);

    await blocker.query('ROLLBACK');
    await blocker.end();
    expect((await book()).status).toBe(201);
  });

  it('answers 503 BUSY when no database connection is free', async () => {
    const user = await crowded.createUser();
    const held = await tiny.pool.connect();
    const res = await crowded.api().get('/api/bookings/me').set(user.auth);
    held.release();
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('BUSY');
  });
});

describe('readiness for a load balancer', () => {
  it('is ready when the database answers', async () => {
    const res = await h.api().get('/health/ready');
    expect([res.status, res.body]).toEqual([200, { status: 'ready' }]);
  });

  it('is not ready when the database cannot be reached', async () => {
    const down = createDatabase('postgres://x:x@127.0.0.1:1/x', false, { connectTimeoutMs: 200 });
    const app = createHarness({ db: down.db });
    const res = await app.api().get('/health/ready');
    expect(res.status).toBe(503);
    await Promise.all([app.close(), down.pool.end()]);
  });
});

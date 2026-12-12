import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, poolOverloaded } from '../../src/db/client.js';
import { appUrl } from '../support/database.js';
import { createHarness } from '../support/harness.js';

let overloaded = false;
const h = createHarness({ isOverloaded: () => overloaded });
afterAll(() => h.close());
beforeEach(async () => {
  overloaded = false;
  await h.truncate();
});

describe('turning requests away when the queue is already long', () => {
  it('answers 503 BUSY with Retry-After and does no work', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    overloaded = true;

    const res = await h
      .api()
      .post(`/api/events/${event.id}/book`)
      .set(user.auth)
      .send({ tickets: 1 });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('BUSY');
    expect(res.headers['retry-after']).toBeDefined();
    expect(await h.bookingCount(event.id)).toBe(0);
  });

  it('keeps answering health checks, so the server is not taken for dead', async () => {
    overloaded = true;
    expect((await h.api().get('/health')).status).toBe(200);
    expect((await h.api().get('/health/ready')).status).toBe(200);
  });

  it('accepts requests again as soon as the queue has drained', async () => {
    const user = await h.createUser();
    overloaded = true;
    expect((await h.api().get('/api/bookings/me').set(user.auth)).status).toBe(503);
    overloaded = false;
    expect((await h.api().get('/api/bookings/me').set(user.auth)).status).toBe(200);
  });
});

describe('poolOverloaded', () => {
  it('is true only once more requests are waiting than allowed', async () => {
    const { pool } = createDatabase(appUrl(), false, { max: 1, connectTimeoutMs: 5000 });
    const busy = poolOverloaded(pool, 2);
    const held = await pool.connect();
    expect(busy()).toBe(false);

    const waiting = [pool.connect(), pool.connect()];
    await new Promise((resolve) => setImmediate(resolve));
    expect(busy()).toBe(true);

    held.release();
    for (const next of waiting) (await next).release();
    expect(busy()).toBe(false);
    await pool.end();
  });
});

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import { appUrl } from '../support/database.js';
import { createHarness } from '../support/harness.js';

const h = createHarness();
const api = new pg.Pool({ connectionString: appUrl(), max: 1 });
beforeEach(() => h.truncate());
afterAll(async () => {
  await api.end();
  await h.close();
});

/** Runs a query the way Supabase's data API would for a signed-in user. */
async function asSupabaseUser(userId: string, query: string) {
  const client = await h.owner.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [userId]);
    await client.query('SET LOCAL ROLE authenticated');
    return (await client.query(query)).rows;
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

describe('Row Level Security', () => {
  it('shows a signed-in user only their own profile and bookings', async () => {
    const event = await h.createEvent();
    const [mine, other] = [await h.createUser(), await h.createUser()];
    for (const user of [mine, other]) {
      await h.api().post(`/api/events/${event.id}/book`).set(user.auth).send({ tickets: 1 });
    }
    expect(await asSupabaseUser(mine.id, 'SELECT id FROM profiles')).toEqual([{ id: mine.id }]);
    expect(await asSupabaseUser(mine.id, 'SELECT user_id FROM bookings')).toEqual([
      { user_id: mine.id },
    ]);
  });

  it.each([
    "UPDATE profiles SET role = 'admin'",
    'UPDATE events SET available_seats = 0',
    'DELETE FROM bookings',
    'DELETE FROM booking_seats',
    'DELETE FROM banners',
    'DELETE FROM payments',
  ])('stops a signed-in user running: %s', async (query) => {
    const user = await h.createUser();
    await expect(asSupabaseUser(user.id, query)).rejects.toThrow(/permission denied/);
  });
});

describe('seat bookings', () => {
  it('are visible to a signed-in user only for their own bookings', async () => {
    const event = await h.createEvent({ category: 'theatre' });
    const [mine, other] = [await h.createUser(), await h.createUser()];
    for (const [user, seat] of [
      [mine, 'A1'],
      [other, 'A2'],
    ] as const) {
      await h
        .api()
        .post(`/api/events/${event.id}/book`)
        .set(user.auth)
        .send({ seats: [seat] });
    }
    expect(await asSupabaseUser(mine.id, 'SELECT seat FROM booking_seats')).toEqual([
      { seat: 'A1' },
    ]);
  });
});

describe('API database role', () => {
  it.each([
    "UPDATE profiles SET role = 'admin'",
    'DELETE FROM bookings',
    'DELETE FROM booking_seats',
    'DROP TABLE events',
    'SELECT * FROM auth.users',
  ])('cannot run: %s', async (query) => {
    await expect(api.query(query)).rejects.toThrow(/permission denied|must be owner/);
  });
});

describe('constraints', () => {
  it.each([
    'UPDATE events SET available_seats = -1',
    'UPDATE events SET available_seats = total_seats + 1',
    'UPDATE events SET ticket_price = -1',
  ])('reject: %s', async (query) => {
    await h.createEvent();
    await expect(h.owner.query(query)).rejects.toThrow(/violates check constraint/);
  });

  it('never takes the role from signup metadata', async () => {
    await h.owner.query(
      `INSERT INTO auth.users (id, email, raw_user_meta_data)
       VALUES (gen_random_uuid(), 'sneaky@example.test', '{"role":"admin"}')`,
    );
    const { rows } = await h.owner.query('SELECT role, name FROM profiles');
    expect(rows).toEqual([{ role: 'customer', name: 'sneaky' }]);
  });
});

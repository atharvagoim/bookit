import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO } from '../../src/modules/auth/demo.js';
import { createHarness } from '../support/harness.js';
import { LocalAuthProvider } from '../support/local-auth-provider.js';

const password = 'a-long-demo-password';
const send = vi.fn(async () => {});
const h = createHarness({ demoPassword: password, mailer: { send } });
const plain = createHarness();
afterAll(() => Promise.all([h.close(), plain.close()]));

beforeEach(async () => {
  await h.truncate();
  send.mockClear();
  const provider = new LocalAuthProvider(h.owner);
  for (const { email, name } of Object.values(DEMO))
    await provider.signUp({ name, email, password });
  await h.owner.query("UPDATE profiles SET role = 'admin' WHERE email = $1", [DEMO.admin.email]);
});

async function demo(role: string) {
  const res = await h.api().post('/api/auth/demo').send({ role });
  return { res, auth: { Authorization: `Bearer ${res.body.data?.accessToken}` } };
}

describe('the demo sign-in', () => {
  it('opens either account without a password, and never gives the password away', async () => {
    for (const role of ['customer', 'admin']) {
      const { res, auth } = await demo(role);
      expect(res.status).toBe(200);
      expect(res.body.data.user).toMatchObject({ role, demo: true });
      expect(JSON.stringify(res.body) + res.text).not.toContain(password);
      expect(String(res.headers['set-cookie'])).toMatch(/bookit_refresh=.*HttpOnly/i);
      const me = await h.api().get('/api/auth/me').set(auth);
      expect(me.body.data).toMatchObject({ role, demo: true });
    }
    expect((await demo('owner')).res.status).toBe(400);
  });

  it('says whether there is one, and is off unless set up', async () => {
    expect((await h.api().get('/api/auth/demo')).body.data).toEqual({ available: true });
    expect((await plain.api().get('/api/auth/demo')).body.data).toEqual({ available: false });
    const res = await plain.api().post('/api/auth/demo').send({ role: 'admin' });
    expect(res.status).toBe(404);
  });

  it('does not mark anyone else as a demo', async () => {
    const user = await h.createUser('admin');
    expect((await h.api().get('/api/auth/me').set(user.auth)).body.data.demo).toBeUndefined();
  });
});

describe('the demo customer', () => {
  it('can book and cancel like anyone, without an email going to nobody', async () => {
    const event = await h.createEvent();
    const { auth } = await demo('customer');
    const made = await h.api().post(`/api/events/${event.id}/book`).set(auth).send({ tickets: 1 });
    expect(made.status).toBe(201);
    const { id } = made.body.data;
    expect((await h.api().post(`/api/bookings/${id}/cancel`).set(auth)).status).toBe(200);
    expect(send).not.toHaveBeenCalled();
  });

  it('cannot change the account that everyone shares', async () => {
    const { auth } = await demo('customer');
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1]);
    const account = '/api/auth/account';
    const tries = [
      h.api().put(`${account}/name`).set(auth).send({ name: 'Someone rude' }),
      h.api().put(`${account}/email`).set(auth).send({ email: 'a@example.test', password }),
      h
        .api()
        .put(`${account}/password`)
        .set(auth)
        .send({ currentPassword: password, newPassword: 'taken-over-1' }),
      h.api().put(`${account}/avatar`).set(auth).set('Content-Type', 'image/png').send(png),
      h.api().delete(`${account}/avatar`).set(auth),
      h.api().post(`${account}/sign-out-everywhere`).set(auth),
    ];
    for (const res of await Promise.all(tries)) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('DEMO_ACCOUNT');
    }
    expect((await demo('customer')).res.body.data.user.name).toBe(DEMO.customer.name);
  });
});

describe('the demo admin', () => {
  it('can open every part of the portal', async () => {
    const { auth } = await demo('admin');
    for (const path of ['overview', 'events', 'bookings', 'banners']) {
      expect((await h.api().get(`/api/admin/${path}`).set(auth)).status, path).toBe(200);
    }
    // Switched off in this test, so 503; what matters is that it is not refused.
    const ai = await h.api().post('/api/admin/ai/insights').set(auth).send({ days: 7 });
    expect(ai.status).not.toBe(403);
  });

  it('cannot change anything', async () => {
    const event = await h.createEvent();
    const { auth } = await demo('admin');
    const tries = [
      h.api().post('/api/events').set(auth).send(h.eventInput()),
      h.api().put(`/api/events/${event.id}`).set(auth).send({ name: 'Defaced' }),
      h.api().delete(`/api/events/${event.id}`).set(auth),
      h.api().post(`/api/events/${event.id}/add-seats`).set(auth).send({ seats: 5 }),
      h.api().delete(`/api/events/${event.id}/cover`).set(auth),
      h.api().post('/api/admin/banners').set(auth).send({ eventId: event.id }),
      h.api().post('/api/admin/ai/../banners').set(auth).send({ eventId: event.id }),
    ];
    for (const res of await Promise.all(tries)) expect([403, 404]).toContain(res.status);
    expect(await h.seatsLeft(event.id)).toBe(10);
    const banners = await h.api().get('/api/admin/banners').set(auth);
    expect(banners.body.data).toEqual([]);
  });

  it('sees bookings without who made them', async () => {
    const event = await h.createEvent();
    const customer = await h.createUser();
    await h.api().post(`/api/events/${event.id}/book`).set(customer.auth).send({ tickets: 1 });
    const { auth } = await demo('admin');
    const res = await h.api().get('/api/admin/bookings').set(auth);
    expect(res.body.data).toHaveLength(1);
    expect(res.text).not.toContain(customer.email);
    expect(res.text).not.toContain('Test customer');

    const real = await h.createUser('admin');
    expect((await h.api().get('/api/admin/bookings').set(real.auth)).text).toContain(
      customer.email,
    );
  });
});

import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../support/harness.js';

const h = createHarness();
beforeEach(() => h.truncate());
afterAll(() => h.close());

type User = Awaited<ReturnType<typeof h.createUser>>;
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]), Buffer.alloc(64, 2)]);

const put = (user: User, id: string, body: Buffer, type = 'image/jpeg') =>
  h.api().put(`/api/events/${id}/cover`).set(user.auth).set('Content-Type', type).send(body);
const coverOf = async (user: User, id: string) =>
  (await h.api().get(`/api/events/${id}`).set(user.auth)).body.data.cover as string | null;

describe('event covers', () => {
  it('lets an admin add one, which anyone can then load', async () => {
    const admin = await h.createUser('admin');
    const event = await h.createEvent();
    expect(await coverOf(admin, event.id)).toBeNull();

    expect((await put(admin, event.id, jpeg)).status).toBe(204);
    const url = await coverOf(admin, event.id);
    expect(url).toMatch(new RegExp(`^/api/events/${event.id}/cover\\?v=\\d+$`));
    const image = await h.api().get(url!);
    expect(image.status).toBe(200);
    expect(image.headers['content-type']).toBe('image/jpeg');
    expect(image.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(Buffer.from(image.body)).toEqual(jpeg);
  });

  it('replaces it with a new address, and removes it', async () => {
    const admin = await h.createUser('admin');
    const event = await h.createEvent();
    await put(admin, event.id, jpeg);
    const first = await coverOf(admin, event.id);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await put(admin, event.id, png, 'image/png');
    expect(await coverOf(admin, event.id)).not.toBe(first);
    expect((await h.api().get(`/api/events/${event.id}/cover`)).headers['content-type']).toBe(
      'image/png',
    );

    const gone = await h.api().delete(`/api/events/${event.id}/cover`).set(admin.auth);
    expect(gone.status).toBe(204);
    expect(await coverOf(admin, event.id)).toBeNull();
    expect((await h.api().get(`/api/events/${event.id}/cover`)).status).toBe(404);
  });

  it('shows it in listings and on bookings', async () => {
    const admin = await h.createUser('admin');
    const event = await h.createEvent();
    await put(admin, event.id, jpeg);
    const user = await h.createUser();
    const list = await h.api().get('/api/events/search').set(user.auth);
    expect(list.body.data[0].cover).toContain('/cover?v=');
    await h.api().post(`/api/events/${event.id}/book`).set(user.auth).send({ tickets: 1 });
    const mine = await h.api().get('/api/bookings/me').set(user.auth);
    expect(mine.body.data[0].event.cover).toContain('/cover?v=');
  });

  it('is only for admins to change', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    expect((await put(user, event.id, jpeg)).status).toBe(403);
    expect((await h.api().delete(`/api/events/${event.id}/cover`).set(user.auth)).status).toBe(403);
    const anonymous = await h
      .api()
      .put(`/api/events/${event.id}/cover`)
      .set('Content-Type', 'image/jpeg')
      .send(jpeg);
    expect(anonymous.status).toBe(401);
  });

  it.each([
    ['a drawing that can run scripts', Buffer.from('<svg/>'), 'image/svg+xml'],
    ['bytes that are not the type they claim', Buffer.from('<html></html>'), 'image/jpeg'],
    ['nothing', Buffer.alloc(0), 'image/png'],
    ['a file over 3 MB', Buffer.concat([jpeg, Buffer.alloc(3_200_000)]), 'image/jpeg'],
  ])('refuses %s', async (_what, body, type) => {
    const admin = await h.createUser('admin');
    const event = await h.createEvent();
    const res = await put(admin, event.id, body, type);
    expect([400, 413, 415]).toContain(res.status);
    expect(await coverOf(admin, event.id)).toBeNull();
  });

  it('cannot be added to an event that does not exist', async () => {
    const admin = await h.createUser('admin');
    expect((await put(admin, randomUUID(), jpeg)).status).toBe(404);
  });
});

describe('searching the admin inventory', () => {
  it('finds events by name or code, past ones included', async () => {
    const admin = await h.createUser('admin');
    await h.createEvent({ name: 'Jazz Night', eventCode: 'CON-JAZZ' });
    const past = await h.createEvent({ name: 'Old Fair', eventCode: 'FST-OLD' });
    await h.startEvent(past.id);
    const find = async (q: string) =>
      (await h.api().get('/api/admin/events').query({ q }).set(admin.auth)).body.data.map(
        (e: { name: string }) => e.name,
      );

    expect(await find('jazz')).toEqual(['Jazz Night']);
    expect(await find('fst-')).toEqual(['Old Fair']);
    expect(await find('%')).toEqual([]);
    expect((await find('')).length).toBe(2);
  });
});

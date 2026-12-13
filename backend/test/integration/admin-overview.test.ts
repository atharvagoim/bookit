import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../support/harness.js';

const h = createHarness();
beforeEach(() => h.truncate());
afterAll(() => h.close());

type User = Awaited<ReturnType<typeof h.createUser>>;
const overview = (user: User, days?: string) =>
  h
    .api()
    .get(`/api/admin/overview${days === undefined ? '' : `?days=${days}`}`)
    .set(user.auth);

async function book(user: User, eventId: string, tickets: number, daysAgo = 0) {
  const res = await h.api().post(`/api/events/${eventId}/book`).set(user.auth).send({ tickets });
  expect(res.status).toBe(201);
  const { id } = res.body.data;
  await h.owner.query(
    `UPDATE bookings SET booked_at = now() - make_interval(days => $2) WHERE id = $1`,
    [id, daysAgo],
  );
  return id as string;
}

describe('the admin overview', () => {
  it('counts this period against the one before it', async () => {
    const [admin, customer] = [await h.createUser('admin'), await h.createUser()];
    const jazz = await h.createEvent({ name: 'Jazz', ticketPrice: '100.00', totalSeats: 50 });
    await book(customer, jazz.id, 2);
    await book(customer, jazz.id, 1, 3);
    const cancelled = await book(customer, jazz.id, 4, 1);
    await h.api().post(`/api/bookings/${cancelled}/cancel`).set(customer.auth);
    await book(customer, jazz.id, 5, 10); // the seven days before
    await book(customer, jazz.id, 9, 40); // long before either

    const { status, body } = await overview(admin, '7');
    expect(status).toBe(200);
    expect(body.data.days).toBe(7);
    expect(body.data.current).toEqual({
      revenue: '300.00',
      bookings: 2,
      tickets: 3,
      cancellations: 1,
    });
    expect(body.data.previous).toEqual({
      revenue: '500.00',
      bookings: 1,
      tickets: 5,
      cancellations: 0,
    });
  });

  it('gives every day of the period, empty ones too, adding up to the total', async () => {
    const [admin, customer] = [await h.createUser('admin'), await h.createUser()];
    const jazz = await h.createEvent({ ticketPrice: '99.50', totalSeats: 50 });
    await book(customer, jazz.id, 2);
    await book(customer, jazz.id, 1, 3);
    const { daily, current } = (await overview(admin, '7')).body.data;
    expect(daily).toHaveLength(7);
    expect(daily.map((d: { day: string }) => d.day)).toEqual(
      [...daily.map((d: { day: string }) => d.day)].sort(),
    );
    expect(daily.filter((d: { bookings: number }) => d.bookings === 0)).toHaveLength(5);
    const sum = daily.reduce((n: number, d: { revenue: string }) => n + Number(d.revenue), 0);
    expect(sum).toBeCloseTo(Number(current.revenue));
  });

  it('ranks events by what they earned, and lists those nearly full', async () => {
    const [admin, customer] = [await h.createUser('admin'), await h.createUser()];
    const small = await h.createEvent({ name: 'Small', ticketPrice: '10.00', totalSeats: 10 });
    const big = await h.createEvent({ name: 'Big', ticketPrice: '500.00', totalSeats: 100 });
    const gone = await h.createEvent({ name: 'Gone', ticketPrice: '10.00', totalSeats: 5 });
    await book(customer, small.id, 9);
    await book(customer, big.id, 1);
    await book(customer, gone.id, 5);
    await h.startEvent(gone.id); // over, so adding seats would not help
    const { topEvents, nearlyFull } = (await overview(admin)).body.data;
    expect(topEvents.map((e: { name: string }) => e.name)).toEqual(['Big', 'Small', 'Gone']);
    expect(topEvents[0]).toMatchObject({ revenue: '500.00', tickets: 1 });
    expect(nearlyFull).toEqual([
      expect.objectContaining({ name: 'Small', totalSeats: 10, availableSeats: 1 }),
    ]);
  });

  it('is empty rather than broken with no bookings, and 30 days unless asked', async () => {
    const { data } = (await overview(await h.createUser('admin'))).body;
    expect(data.days).toBe(30);
    expect(data.daily).toHaveLength(30);
    expect(data.current).toEqual({ revenue: '0.00', bookings: 0, tickets: 0, cancellations: 0 });
    expect(data.topEvents).toEqual([]);
  });

  it('is for admins, over a period on offer', async () => {
    expect((await overview(await h.createUser())).status).toBe(403);
    expect((await h.api().get('/api/admin/overview')).status).toBe(401);
    expect((await overview(await h.createUser('admin'), '5000')).status).toBe(400);
  });

  it('never includes who booked', async () => {
    const [admin, customer] = [await h.createUser('admin'), await h.createUser()];
    const jazz = await h.createEvent();
    await book(customer, jazz.id, 1);
    expect((await overview(admin)).text).not.toContain(customer.email);
  });
});

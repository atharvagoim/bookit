import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Email, Mailer } from '../../src/modules/mail/mailer.js';
import { createHarness } from '../support/harness.js';

const sent: Email[] = [];
let broken = false;
const mailer: Mailer = {
  async send(email) {
    if (broken) throw new Error('mail server down');
    sent.push(email);
  },
};
const h = createHarness({ mailer });

beforeEach(async () => {
  await h.truncate();
  sent.length = 0;
  broken = false;
});
afterAll(() => h.close());

async function setup(event: Record<string, unknown> = {}) {
  const { id } = await h.createEvent({ name: 'Jazz <Night>', venue: 'Blue Room, Pune', ...event });
  const user = await h.createUser();
  const book = (body: object = { tickets: 2 }, key = 'key-12345678') =>
    h.api().post(`/api/events/${id}/book`).set(user.auth).set('Idempotency-Key', key).send(body);
  return { user, book };
}

describe('the email after a booking', () => {
  it('goes to whoever booked, with what they need', async () => {
    const { user, book } = await setup();
    const res = await book();
    expect(res.status).toBe(201);
    expect(sent).toHaveLength(1);
    const [email] = sent;
    expect(email!.to).toBe(user.email);
    expect(email!.subject).toBe('Your tickets for Jazz <Night>');
    const reference = res.body.data.id.slice(0, 8).toUpperCase();
    for (const text of ['Jazz <Night>', 'Blue Room, Pune', 'Tickets: 2', '500.00', reference]) {
      expect(email!.text).toContain(text);
    }
    // Names are written by admins: shown as text, never as markup.
    expect(email!.html).toContain('Jazz &lt;Night&gt;');
    expect(email!.html).not.toContain('<Night>');
  });

  it('is not sent again when the same booking is retried', async () => {
    const { book } = await setup();
    await book();
    expect((await book()).status).toBe(200);
    expect(sent).toHaveLength(1);
  });

  it('is not sent when nothing was booked', async () => {
    const { book } = await setup({ totalSeats: 1 });
    expect((await book({ tickets: 2 })).status).toBe(409);
    expect(sent).toHaveLength(0);
  });

  it('never costs you the booking when it cannot be sent', async () => {
    broken = true;
    const { book } = await setup();
    expect((await book()).status).toBe(201);
  });
});

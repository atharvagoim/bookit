import { waitUntil } from '@vercel/functions';
import { Router, type RequestHandler } from 'express';
import { currentUser } from '../../middleware/authenticate.js';
import { bookingEmail } from '../mail/booking-email.js';
import type { Mailer } from '../mail/mailer.js';
import { findUserById } from '../users/users.repository.js';
import type { Database } from '../../db/client.js';
import { parse, parseId } from '../../shared/validation.js';
import type { BookingsService } from './bookings.service.js';
import { bookSchema, confirmSchema, idempotencyKeySchema } from './bookings.validators.js';

const keyOf = (req: Parameters<RequestHandler>[0]) => {
  const header = req.get('Idempotency-Key');
  return header === undefined ? undefined : parse(idempotencyKeySchema, header);
};

type Booked = Parameters<typeof bookingEmail>[1];

/**
 * Once per booking, and after the answer: a slow or failing mail server costs nothing. Vercel
 * pauses the server once it has answered, so it is asked to wait for this. Demo accounts have no
 * inbox, so none is sent to them.
 */
export function emailBooking(
  mailer: Mailer | undefined,
  to: { name: string; email: string; demo?: true },
  booking: Booked,
  log: { warn: (context: object, message: string) => void },
) {
  if (!mailer || to.demo) return;
  waitUntil(
    mailer
      .send(bookingEmail(to, booking))
      .catch(() => log.warn({ bookingId: booking.id }, 'Booking email not sent')),
  );
}

/** The same email, for a booking confirmed with nobody signed in: by a webhook or the sweep. */
export async function emailBuyer(
  db: Database,
  mailer: Mailer | undefined,
  { booking, userId }: { booking: Booked; userId: string },
  log: { warn: (context: object, message: string) => void },
) {
  const buyer = mailer && (await findUserById(db, userId));
  if (buyer) emailBooking(mailer, buyer, booking, log);
}

/** POST /api/events/:id/book lives under /events but belongs to this module. */
export function bookEventHandler(service: BookingsService, mailer?: Mailer): RequestHandler {
  return async (req, res) => {
    const { tickets, seats, stand, payment } = parse(bookSchema, req.body);
    const idempotencyKey = keyOf(req);
    const { booking, replayed } = await service.book({
      userId: currentUser(req).id,
      eventId: parseId(req.params.id, 'Event'),
      tickets,
      seats,
      stand,
      payment,
      idempotencyKey,
    });
    if (replayed) res.set('Idempotent-Replayed', 'true');
    res.status(replayed ? 200 : 201).json({ data: booking });
    if (!replayed) emailBooking(mailer, currentUser(req), booking, req.log);
  };
}

/** GET /api/events/:id/seats. The hall of a film and which seats are gone. */
export function seatMapHandler(service: BookingsService): RequestHandler {
  return async (req, res) => {
    res.json({ data: await service.seatMap(parseId(req.params.id, 'Event')) });
  };
}

/** GET /api/events/:id/stands. The stands of a cricket or football match. */
export function standsHandler(service: BookingsService): RequestHandler {
  return async (req, res) => {
    res.json({ data: await service.stands(parseId(req.params.id, 'Event')) });
  };
}

/**
 * POST /api/events/:id/order. Holds the seats, and makes the provider's order for them. With the
 * same Idempotency-Key, the same hold comes back.
 */
export function orderHandler(service: BookingsService): RequestHandler {
  return async (req, res) => {
    const { tickets, seats, stand } = parse(bookSchema, req.body);
    const order = await service.order({
      userId: currentUser(req).id,
      eventId: parseId(req.params.id, 'Event'),
      tickets,
      seats,
      stand,
      idempotencyKey: keyOf(req),
    });
    res.json({ data: order });
  };
}

export function bookingRoutes(
  service: BookingsService,
  { mailer, limiter }: { mailer?: Mailer; limiter: RequestHandler },
): Router {
  const router = Router();

  /** After paying in the provider's window: the quick way to hear, ahead of the webhook. */
  router.post('/:id/confirm', limiter, async (req, res) => {
    const { payment } = parse(confirmSchema, req.body);
    const user = currentUser(req);
    const confirmed = await service.confirm(parseId(req.params.id, 'Booking'), payment, user.id);
    res.json({ data: confirmed.booking });
    if (!confirmed.replayed) emailBooking(mailer, user, confirmed.booking, req.log);
  });

  router.get('/me', async (req, res) => {
    res.json({ data: await service.listMine(currentUser(req).id) });
  });

  router.post('/:id/cancel', async (req, res) => {
    const bookingId = parseId(req.params.id, 'Booking');
    res.json({ data: await service.cancel(currentUser(req).id, bookingId) });
  });

  return router;
}

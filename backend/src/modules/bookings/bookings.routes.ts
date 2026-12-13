import { Router, type RequestHandler } from 'express';
import { currentUser } from '../../middleware/authenticate.js';
import { parse, parseId } from '../../shared/validation.js';
import type { BookingsService } from './bookings.service.js';
import { bookSchema, idempotencyKeySchema } from './bookings.validators.js';

/** POST /api/events/:id/book lives under /events but belongs to this module. */
export function bookEventHandler(service: BookingsService): RequestHandler {
  return async (req, res) => {
    const { tickets, seats, stand, payment } = parse(bookSchema, req.body);
    const header = req.get('Idempotency-Key');
    const idempotencyKey = header === undefined ? undefined : parse(idempotencyKeySchema, header);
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

/** POST /api/events/:id/order. An order with the payment provider for what would be booked. */
export function orderHandler(service: BookingsService): RequestHandler {
  return async (req, res) => {
    const { tickets, seats, stand } = parse(bookSchema, req.body);
    const order = await service.order({
      userId: currentUser(req).id,
      eventId: parseId(req.params.id, 'Event'),
      tickets,
      seats,
      stand,
    });
    res.json({ data: order });
  };
}

export function bookingRoutes(service: BookingsService): Router {
  const router = Router();

  router.get('/me', async (req, res) => {
    res.json({ data: await service.listMine(currentUser(req).id) });
  });

  router.post('/:id/cancel', async (req, res) => {
    const bookingId = parseId(req.params.id, 'Booking');
    res.json({ data: await service.cancel(currentUser(req).id, bookingId) });
  });

  return router;
}

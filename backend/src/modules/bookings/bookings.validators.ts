import { z } from 'zod';
import { bySeat } from './seat-map.js';

export const MAX_TICKETS_PER_BOOKING = 10;

const tickets = z
  // No coercion: "2", 2.5, 0 and -1 are all rejected.
  .number({ error: 'Tickets must be a number' })
  .int('Tickets must be a whole number')
  .min(1, 'Book at least 1 ticket')
  .max(MAX_TICKETS_PER_BOOKING, `Book at most ${MAX_TICKETS_PER_BOOKING} tickets`);

const seats = z
  .array(z.string().regex(/^[A-Z]{1,3}[1-9]\d?$/, 'Use seat names such as A1'))
  .min(1, 'Choose at least 1 seat')
  .max(MAX_TICKETS_PER_BOOKING, `Book at most ${MAX_TICKETS_PER_BOOKING} seats`)
  .refine((chosen) => new Set(chosen).size === chosen.length, 'Choose each seat once');

/** Films are booked by seat, everything else by number of tickets. */
export const bookSchema = z
  .object({
    tickets: tickets.optional(),
    seats: seats.optional(),
    stand: z
      .string()
      .regex(/^[A-Z]{2,10}$/, 'Choose a stand')
      .optional(),
    // A mock token, or the three values Razorpay's checkout window returns.
    payment: z
      .union([
        z.string().max(100),
        z.object({
          orderId: z.string().max(60),
          paymentId: z.string().max(60),
          signature: z.string().max(200),
        }),
      ])
      .optional(),
  })
  .superRefine((body, context) => {
    const wrong = (message: string) =>
      context.addIssue({ code: 'custom', path: ['tickets'], message });
    if (!body.seats && body.tickets === undefined) wrong('Tickets must be a number');
    else if (body.seats && body.tickets !== undefined && body.tickets !== body.seats.length) {
      wrong('Tickets must match the number of seats');
    }
  })
  .transform((body) => ({
    tickets: body.seats?.length ?? body.tickets!,
    seats: body.seats && [...body.seats].sort(bySeat),
    stand: body.stand,
    payment: body.payment,
  }));

/** What Razorpay's checkout window returns, for POST /api/bookings/:id/confirm. */
export const confirmSchema = z.object({
  payment: z.object({
    orderId: z.string().max(60),
    paymentId: z.string().max(60),
    signature: z.string().max(200),
  }),
});

export const idempotencyKeySchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{8,100}$/, 'Idempotency-Key must be 8-100 letters, digits, - or _');

import express, { type RequestHandler } from 'express';
import { z } from 'zod';
import { AppError } from '../../shared/errors.js';
import type { BookingsService } from '../bookings/bookings.service.js';
import * as bookings from '../bookings/bookings.repository.js';
import type { Database } from '../../db/client.js';
import type { HoldingGateway } from './gateway.js';

const HANDLED = new Set(['payment.authorized', 'payment.captured']);

const notice = z.object({
  event: z.string(),
  payload: z
    .object({
      payment: z
        .object({ entity: z.object({ id: z.string(), order_id: z.string().nullish() }) })
        .optional(),
    })
    .optional(),
});

type Confirmed = Awaited<ReturnType<BookingsService['confirm']>>;

/**
 * POST /api/payments/razorpay/webhook. Razorpay's own word that a payment was made, which counts
 * even if the customer's browser never comes back. Read raw, as the signature covers the exact
 * bytes. Safe to receive any number of times: confirming a booking happens once.
 */
export function razorpayWebhook(
  db: Database,
  gateway: HoldingGateway,
  service: BookingsService,
  onConfirmed: (confirmed: Confirmed) => void,
): RequestHandler[] {
  return [
    express.raw({ type: () => true, limit: '64kb' }),
    async (req, res) => {
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (!gateway.webhookSigned(body, req.get('X-Razorpay-Signature') ?? '')) {
        throw new AppError(400, 'BAD_SIGNATURE', 'The webhook signature does not match');
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(body.toString('utf8'));
      } catch {
        parsed = null;
      }
      const message = notice.safeParse(parsed);
      const payment = message.success ? message.data.payload?.payment?.entity : undefined;
      // Anything else is acknowledged, so that Razorpay does not keep sending it.
      if (!message.success || !HANDLED.has(message.data.event) || !payment?.order_id) {
        return void res.json({ received: true });
      }
      const booking = await bookings.findByOrder(db, payment.order_id);
      if (booking) {
        try {
          const confirmed = await service.confirm(booking.id, { paymentId: payment.id });
          if (!confirmed.replayed) onConfirmed(confirmed);
        } catch (error) {
          // A payment that cannot be accepted is settled here: sending it again changes nothing.
          // Anything else fails, so that Razorpay tries again later.
          if (!(error instanceof AppError) || error.status >= 500) throw error;
          req.log.warn({ bookingId: booking.id, code: error.code }, 'Webhook payment not booked');
        }
      }
      res.json({ received: true });
    },
  ];
}

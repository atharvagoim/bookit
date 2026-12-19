import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../../shared/errors.js';
import type { Buyer, Due, HoldingGateway, SignedPayment } from './gateway.js';

const API = 'https://api.razorpay.com/v1';
const TIMEOUT_MS = 10_000;

const paise = (rupees: string) => Math.round(Number(rupees) * 100);

const declined = () =>
  new AppError(402, 'PAYMENT_DECLINED', 'That payment could not be accepted. You were not booked');
const unavailable = () =>
  new AppError(502, 'PAYMENT_PROVIDER_ERROR', 'The payment service is unavailable. Try again');

const orderSchema = z.object({
  id: z.string(),
  amount: z.number(),
  notes: z.object({ userId: z.string(), eventId: z.string(), bookingId: z.string() }),
});
const paymentSchema = z.object({
  id: z.string(),
  order_id: z.string(),
  amount: z.number(),
  status: z.string(),
});
const PAID = ['authorized', 'captured'];

/** Constant-time comparison of two hex signatures. */
function same(given: string, expected: string) {
  return (
    given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected))
  );
}

/**
 * Razorpay in test mode, over its REST API. The seats are held first; the browser then pays in
 * Razorpay's own window. Nothing is taken until this server has checked the order, the amount and
 * the buyer, and asks Razorpay to capture it. An uncaptured payment is released by Razorpay.
 */
export class RazorpayGateway implements HoldingGateway {
  readonly provider = 'razorpay';

  constructor(
    private readonly keyId: string,
    private readonly keySecret: string,
    private readonly fetcher: typeof fetch = fetch,
    /** Absent: webhooks are refused, and the browser and the sweep confirm instead. */
    private readonly webhookSecret?: string,
  ) {
    if (!keyId.startsWith('rzp_test_')) {
      throw new Error('Only a Razorpay test key (rzp_test_...) may be used');
    }
  }

  async createOrder({
    amount,
    userId,
    eventId,
    bookingId,
  }: Buyer & { bookingId: string; amount: string }) {
    const order = await this.call('/orders', {
      amount: paise(amount),
      currency: 'INR',
      // Captured by this server once the payment has been checked.
      payment_capture: 0,
      // Ties the order to this booking, so a payment for it cannot pay for anything else.
      notes: { userId, eventId, bookingId },
    });
    const made = z.object({ id: z.string() }).parse(order);
    return this.describeOrder(made.id, amount);
  }

  describeOrder(orderId: string, amount: string) {
    return { orderId, amount: paise(amount), currency: 'INR', keyId: this.keyId };
  }

  signed({ orderId, paymentId, signature }: SignedPayment) {
    const expected = createHmac('sha256', this.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    return same(signature, expected);
  }

  async verify({ bookingId, orderId, paymentId, amount, userId, eventId }: Due) {
    const [order, payment] = await Promise.all([
      this.call(`/orders/${encodeURIComponent(orderId)}`).then((o) => orderSchema.safeParse(o)),
      this.call(`/payments/${encodeURIComponent(paymentId)}`).then((p) =>
        paymentSchema.safeParse(p),
      ),
    ]);
    const due = paise(amount);
    const genuine =
      order.success &&
      payment.success &&
      order.data.notes.bookingId === bookingId &&
      order.data.notes.userId === userId &&
      order.data.notes.eventId === eventId &&
      order.data.amount === due &&
      payment.data.order_id === orderId &&
      payment.data.amount === due &&
      PAID.includes(payment.data.status);
    if (!genuine) throw declined();
    return payment.data.status as 'authorized' | 'captured';
  }

  async capture(paymentId: string, amount: string) {
    try {
      await this.call(`/payments/${encodeURIComponent(paymentId)}/capture`, {
        amount: paise(amount),
        currency: 'INR',
      });
    } catch (error) {
      // Two confirmations at once: the other one has taken it already, which is what was wanted.
      const now = paymentSchema.safeParse(
        await this.call(`/payments/${encodeURIComponent(paymentId)}`),
      );
      if (!(now.success && now.data.status === 'captured')) throw error;
    }
  }

  async paidPayment(orderId: string) {
    const list = z
      .object({ items: z.array(paymentSchema) })
      .parse(await this.call(`/orders/${encodeURIComponent(orderId)}/payments`));
    return list.items.find((p) => PAID.includes(p.status))?.id ?? null;
  }

  webhookSigned(body: Buffer, signature: string) {
    if (!this.webhookSecret) return false;
    return same(signature, createHmac('sha256', this.webhookSecret).update(body).digest('hex'));
  }

  async refund(reference: string, amount: string) {
    const refund = await this.call(`/payments/${encodeURIComponent(reference)}/refund`, {
      amount: paise(amount),
    });
    return { refundId: z.object({ id: z.string() }).parse(refund).id };
  }

  /** A GET, or a POST when there is a body. Errors never carry the key or the reply. */
  private async call(path: string, body?: object): Promise<unknown> {
    let response: Response;
    try {
      response = await this.fetcher(`${API}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: {
          Authorization: `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64')}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw unavailable();
    }
    if (response.status === 404) throw declined();
    if (!response.ok) throw unavailable();
    return response.json().catch(() => {
      throw unavailable();
    });
  }
}

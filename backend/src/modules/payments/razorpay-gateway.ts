import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../../shared/errors.js';
import type { Buyer, Charge, PaymentGateway } from './gateway.js';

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
  notes: z.object({ userId: z.string(), eventId: z.string() }),
});
const paymentSchema = z.object({
  id: z.string(),
  order_id: z.string(),
  amount: z.number(),
  status: z.string(),
});

/**
 * Razorpay in test mode, over its REST API. The browser pays in Razorpay's own window, which
 * returns a signed payment. Nothing is taken until this server has checked that signature, the
 * order it was for and the amount, and asks Razorpay to capture it. An uncaptured payment is
 * released by Razorpay on its own.
 */
export class RazorpayGateway implements PaymentGateway {
  readonly provider = 'razorpay';

  constructor(
    private readonly keyId: string,
    private readonly keySecret: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {
    if (!keyId.startsWith('rzp_test_')) {
      throw new Error('Only a Razorpay test key (rzp_test_...) may be used');
    }
  }

  async createOrder({ amount, userId, eventId }: Buyer & { amount: string }) {
    const order = await this.call('/orders', {
      amount: paise(amount),
      currency: 'INR',
      // We capture it ourselves, once the seats are safely reserved.
      payment_capture: 0,
      // Ties the order to this buyer and event, so it cannot pay for anything else.
      notes: { userId, eventId },
    });
    const made = z.object({ id: z.string(), amount: z.number() }).parse(order);
    return { orderId: made.id, amount: made.amount, currency: 'INR', keyId: this.keyId };
  }

  async charge({ amount, token, userId, eventId }: Charge) {
    if (typeof token === 'string' || !this.signed(token)) throw declined();
    const order = orderSchema.safeParse(
      await this.call(`/orders/${encodeURIComponent(token.orderId)}`),
    );
    const payment = paymentSchema.safeParse(
      await this.call(`/payments/${encodeURIComponent(token.paymentId)}`),
    );
    const due = paise(amount);
    const genuine =
      order.success &&
      payment.success &&
      order.data.notes.userId === userId &&
      order.data.notes.eventId === eventId &&
      order.data.amount === due &&
      payment.data.order_id === token.orderId &&
      payment.data.amount === due &&
      ['authorized', 'captured'].includes(payment.data.status);
    if (!genuine) throw declined();

    if (payment.data.status === 'authorized') {
      await this.call(`/payments/${encodeURIComponent(token.paymentId)}/capture`, {
        amount: due,
        currency: 'INR',
      });
    }
    return { reference: token.paymentId, orderId: token.orderId };
  }

  async refund(reference: string, amount: string) {
    const refund = await this.call(`/payments/${encodeURIComponent(reference)}/refund`, {
      amount: paise(amount),
    });
    return { refundId: z.object({ id: z.string() }).parse(refund).id };
  }

  private signed({ orderId, paymentId, signature }: Exclude<Charge['token'], string>) {
    const expected = createHmac('sha256', this.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    return (
      signature.length === expected.length &&
      timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
    );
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

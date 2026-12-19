/** What the browser hands over: a mock token, or what Razorpay's checkout window returns. */
export type PaymentToken = string | { orderId: string; paymentId: string; signature: string };
export type SignedPayment = Exclude<PaymentToken, string>;

export interface Buyer {
  userId: string;
  eventId: string;
}

export interface Charge extends Buyer {
  /** Rupees, as a two-decimal string. */
  amount: string;
  /** A one-time token from the gateway's browser side. Card details never reach this server. */
  token: PaymentToken;
}

export interface Order {
  orderId: string;
  /** Paise. */
  amount: number;
  currency: string;
  /** The public half of the key, which the checkout window needs. */
  keyId: string;
}

/** A payment for one held booking: what it must be for, and how much. */
export interface Due extends Buyer {
  bookingId: string;
  orderId: string;
  paymentId: string;
  /** Rupees, as a two-decimal string. */
  amount: string;
}

/** What the booking service needs from a payment provider. */
export interface PaymentGateway {
  readonly provider: 'mock' | 'razorpay';
  /** Takes the money there and then, inside the booking. Only for a provider that answers at once. */
  charge?(charge: Charge): Promise<{ reference: string; orderId?: string }>;
  /** Returns the whole amount. */
  refund(reference: string, amount: string): Promise<{ refundId: string }>;
}

/**
 * A provider paid in its own window, which can take minutes. The seats are held first, with no
 * lock kept, and the booking is confirmed once the payment has been checked.
 */
export interface HoldingGateway extends PaymentGateway {
  createOrder(order: Buyer & { bookingId: string; amount: string }): Promise<Order>;
  /** An order made before, described again for the checkout window. Calls nothing. */
  describeOrder(orderId: string, amount: string): Order;
  /** Whether the checkout window's signature is genuine. */
  signed(payment: SignedPayment): boolean;
  /** Checks the payment is for exactly this; throws a 402 when not. Returns where it stands. */
  verify(due: Due): Promise<'authorized' | 'captured'>;
  /** Takes an authorised payment. One that has been taken already is fine. */
  capture(paymentId: string, amount: string): Promise<void>;
  /** A payment made for an order, if there is one. */
  paidPayment(orderId: string): Promise<string | null>;
  /** Whether a webhook's body was signed with the webhook secret. False when none is set. */
  webhookSigned(body: Buffer, signature: string): boolean;
}

export const holds = (gateway?: PaymentGateway): gateway is HoldingGateway =>
  Boolean(gateway && 'createOrder' in gateway);

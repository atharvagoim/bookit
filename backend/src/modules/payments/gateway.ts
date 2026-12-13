/** What the browser hands over: a mock token, or what Razorpay's checkout window returns. */
export type PaymentToken = string | { orderId: string; paymentId: string; signature: string };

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

/** What the booking service needs from a payment provider. */
export interface PaymentGateway {
  readonly provider: 'mock' | 'razorpay';
  /** For providers whose checkout window needs an order made first. */
  createOrder?(order: Buyer & { amount: string }): Promise<Order>;
  /** Takes the money, or throws a 402 when the payment cannot be accepted. */
  charge(charge: Charge): Promise<{ reference: string; orderId?: string }>;
  /** Returns the whole amount. */
  refund(reference: string, amount: string): Promise<{ refundId: string }>;
}

export interface Charge {
  /** Rupees, as a two-decimal string. */
  amount: string;
  /** A one-time token from the gateway's browser side. Card details never reach this server. */
  token: string;
}

/** What the booking service needs from a payment provider. */
export interface PaymentGateway {
  /** Resolves with the provider's reference, or throws a 402 when the payment is refused. */
  charge(charge: Charge): Promise<{ reference: string }>;
}

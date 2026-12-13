import type { PaymentOrder, PaymentToken } from './types';

const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';

type Signed = Exclude<PaymentToken, string>;

interface Response {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: object) => { open(): void };
  }
}

/** Razorpay's own script, added only when somebody is about to pay. */
function load() {
  return new Promise<void>((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error('Could not load Razorpay. Check your connection and try again'));
    };
    document.head.append(script);
  });
}

/**
 * Opens Razorpay's payment window. Card and bank details are typed there, never into Bookit.
 * Resolves with the signed payment, or null if the window was closed.
 */
export async function payWithRazorpay(order: PaymentOrder): Promise<Signed | null> {
  await load();
  return new Promise((resolve) => {
    new window.Razorpay!({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: 'Bookit',
      description: 'Event tickets (test mode)',
      theme: { color: '#7b2ff2' },
      handler: (paid: Response) =>
        resolve({
          orderId: paid.razorpay_order_id,
          paymentId: paid.razorpay_payment_id,
          signature: paid.razorpay_signature,
        }),
      modal: { ondismiss: () => resolve(null) },
    }).open();
  });
}

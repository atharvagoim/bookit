import { useState } from 'react';
import { api, type OrderRequest } from '../../api/endpoints';
import { Notice } from '../../components/states';
import { formatMoney } from '../../lib/format';
import { payWithRazorpay } from '../../lib/razorpay';
import type { PaymentToken } from '../../lib/types';

/**
 * The step before Razorpay's window. A plain overlay rather than a modal <dialog>: a modal would
 * sit above Razorpay's window and block it.
 */
export function RazorpayCheckout({
  amount,
  order,
  pending,
  error,
  onPay,
  onClose,
}: {
  amount: string;
  order: OrderRequest;
  pending: boolean;
  error: Error | null;
  onPay: (payment: PaymentToken) => void;
  onClose: () => void;
}) {
  const [opening, setOpening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function pay() {
    setProblem(null);
    setOpening(true);
    try {
      const paid = await payWithRazorpay(await api.paymentOrder(order));
      if (paid) onPay(paid);
    } catch (failure) {
      setProblem((failure as Error).message);
    } finally {
      setOpening(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-2">
      <div
        role="dialog"
        aria-label="Payment"
        className="bg-card text-ink w-full max-w-md space-y-4 rounded-2xl p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-xl font-bold">Payment</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="hover:bg-ink/5 -mt-1 -mr-2 size-10 cursor-pointer rounded-full text-2xl"
          >
            ×
          </button>
        </div>
        <p className="bg-brand/10 rounded-xl p-3 text-sm">
          <strong>Test mode: no money is taken.</strong> Use Razorpay’s test payment details, for
          example the UPI ID success@razorpay.
        </p>
        {(problem || error) && <Notice tone="error">{problem ?? error?.message}</Notice>}
        <button
          type="button"
          onClick={pay}
          disabled={opening || pending}
          className="btn bg-brand hover:bg-brand/90 w-full text-white"
        >
          {pending ? 'Booking…' : opening ? 'Opening…' : `Pay ${formatMoney(amount)} with Razorpay`}
        </button>
      </div>
    </div>
  );
}

import { useRef, useState } from 'react';
import { api, type OrderRequest } from '../../api/endpoints';
import { Notice } from '../../components/states';
import { formatMoney } from '../../lib/format';
import { payWithRazorpay } from '../../lib/razorpay';
import type { PaymentToken } from '../../lib/types';
import { BillSheet, type BillLine } from './BillSheet';

/** The bill, with the button that opens Razorpay's window. */
export function RazorpayCheckout({
  amount,
  order,
  event,
  line,
  pending,
  error,
  onPay,
  onClose,
}: {
  amount: string;
  order: OrderRequest;
  event: { name: string; venue: string; eventDate: string };
  line: BillLine;
  pending: boolean;
  error: Error | null;
  onPay: (payment: PaymentToken) => void;
  onClose: () => void;
}) {
  const [opening, setOpening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // One hold for this checkout: closing Razorpay's window and opening it again keeps the seats.
  const key = useRef(crypto.randomUUID());

  async function pay() {
    setProblem(null);
    setOpening(true);
    try {
      const made = await api.paymentOrder(order, key.current);
      const paid = await payWithRazorpay(made);
      if (paid) onPay({ ...paid, bookingId: made.bookingId });
    } catch (failure) {
      setProblem((failure as Error).message);
    } finally {
      setOpening(false);
    }
  }

  return (
    <BillSheet
      label="Payment"
      event={event}
      line={line}
      total={amount}
      totalLabel="Amount due"
      onBack={onClose}
    >
      {(problem || error) && <Notice tone="error">{problem ?? error?.message}</Notice>}
      <button
        type="button"
        onClick={pay}
        disabled={opening || pending}
        className="btn bg-brand hover:bg-brand/90 w-full text-white"
      >
        {pending ? 'Booking…' : opening ? 'Opening…' : `Pay ${formatMoney(amount)} with Razorpay`}
      </button>
    </BillSheet>
  );
}

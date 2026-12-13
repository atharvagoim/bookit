import { useState, type FormEvent } from 'react';
import { Field } from '../../components/Field';
import { Notice } from '../../components/states';
import { formatMoney } from '../../lib/format';
import { TEST_CARDS, TEST_UPI, tokenise } from '../../lib/mock-gateway';
import type { PaymentToken } from '../../lib/types';
import type { OrderRequest } from '../../api/endpoints';
import { BillSheet, type BillLine } from './BillSheet';
import { RazorpayCheckout } from './RazorpayCheckout';
import { usePaymentProvider } from './usePaymentProvider';

interface Props {
  amount: string;
  /** What is being bought, for providers that need an order first. */
  order: OrderRequest;
  /** What the bill lists. */
  event: { name: string; venue: string; eventDate: string };
  line: BillLine;
  pending: boolean;
  error: Error | null;
  onPay: (payment: PaymentToken) => void;
  onClose: () => void;
}

/** Razorpay when the server has it set up, otherwise the mock. */
export function Checkout(props: Props) {
  const provider = usePaymentProvider();
  if (!provider) return null;
  return provider === 'razorpay' ? <RazorpayCheckout {...props} /> : <MockCheckout {...props} />;
}

/** The mock payment step. It hands back a token; the card details go nowhere. */
function MockCheckout({ amount, event, line, pending, error, onPay, onClose }: Props) {
  const [kind, setKind] = useState<'card' | 'upi'>('card');
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '' });
  const [upi, setUpi] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const result = tokenise(kind === 'card' ? { kind, ...card } : { kind, id: upi });
    if ('error' in result) return setProblem(result.error);
    setProblem(null);
    onPay(result.token);
  }

  const field = (name: keyof typeof card, label: string, placeholder: string) => (
    <Field label={label}>
      <input
        className="input"
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        value={card[name]}
        onChange={(e) => setCard({ ...card, [name]: e.target.value })}
      />
    </Field>
  );

  return (
    <BillSheet
      label="Payment"
      event={event}
      line={line}
      total={amount}
      totalLabel="Amount due"
      onBack={onClose}
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="bg-brand/10 rounded-xl p-3 text-sm">
          <strong>Test payment: no money is taken.</strong>{' '}
          {kind === 'card'
            ? `Approved: ${TEST_CARDS.approved}. Declined: ${TEST_CARDS.declined}. Any future date and 3 digits.`
            : `Approved: ${TEST_UPI.approved}. Declined: ${TEST_UPI.declined}.`}
        </p>
        <div className="grid grid-cols-2 gap-2">
          {(['card', 'upi'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={kind === option}
              onClick={() => {
                setKind(option);
                setProblem(null);
              }}
              className="border-line aria-pressed:border-brand aria-pressed:bg-brand min-h-11 cursor-pointer rounded-xl border text-sm font-semibold aria-pressed:text-white"
            >
              {option === 'card' ? 'Card' : 'UPI'}
            </button>
          ))}
        </div>
        {kind === 'card' ? (
          <>
            {field('number', 'Card number', '4111 1111 1111 1111')}
            <div className="grid grid-cols-2 gap-3">
              {field('expiry', 'Expiry (MM/YY)', '12/30')}
              {field('cvv', 'CVV', '123')}
            </div>
          </>
        ) : (
          <Field label="UPI ID">
            <input
              className="input"
              autoComplete="off"
              placeholder={TEST_UPI.approved}
              value={upi}
              onChange={(e) => setUpi(e.target.value)}
            />
          </Field>
        )}
        {(problem || error) && <Notice tone="error">{problem ?? error?.message}</Notice>}
        <button
          type="submit"
          className="btn bg-brand hover:bg-brand/90 w-full text-white"
          disabled={pending}
        >
          {pending ? 'Paying…' : `Pay ${formatMoney(amount)}`}
        </button>
      </form>
    </BillSheet>
  );
}

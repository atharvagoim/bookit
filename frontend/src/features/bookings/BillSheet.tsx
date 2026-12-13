import { useEffect, type ReactNode } from 'react';
import { formatDate, formatMoney } from '../../lib/format';

export interface BillLine {
  /** What is being bought, for example "Seats A1, A2" or "VIP". */
  item: string;
  quantity: number;
  unitPrice: string;
}

/**
 * A bill on its own page, over whatever was there, with a way back. A plain overlay rather than a
 * modal <dialog>: a modal would sit above Razorpay's window and block it.
 */
export function BillSheet({
  label,
  event,
  line,
  total,
  totalLabel,
  onBack,
  children,
}: {
  label: string;
  event: { name: string; venue: string; eventDate: string };
  line: BillLine;
  total: string;
  totalLabel: string;
  onBack: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && onBack();
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [onBack]);

  return (
    <div
      role="dialog"
      aria-label={label}
      className="bg-card text-ink fixed inset-0 z-50 overflow-y-auto"
    >
      <div className="mx-auto max-w-lg px-4 py-5">
        <button
          type="button"
          onClick={onBack}
          className="hover:text-brand flex min-h-11 cursor-pointer items-center gap-2 font-semibold"
        >
          <span aria-hidden="true">←</span> Back
        </button>
        <h2 className="mt-3 text-3xl font-extrabold">Your bill</h2>

        <div className="border-line mt-4 rounded-2xl border p-4">
          <p className="text-lg font-bold">{event.name}</p>
          <p className="text-muted text-sm">
            {formatDate(event.eventDate)} · {event.venue}
          </p>
          <div className="border-line mt-4 flex justify-between gap-4 border-t pt-3 text-sm">
            <span>
              <span className="block font-semibold">{line.item}</span>
              <span className="text-muted">{`${line.quantity} × ${formatMoney(line.unitPrice)}`}</span>
            </span>
            <span className="whitespace-nowrap">{formatMoney(total)}</span>
          </div>
          <p className="border-line mt-3 flex justify-between border-t-2 border-dashed pt-3 text-xl font-extrabold">
            <span>Total</span>
            <output aria-label={totalLabel}>{formatMoney(total)}</output>
          </p>
        </div>

        <div className="mt-5 space-y-4">{children}</div>
      </div>
    </div>
  );
}

import { useEffect, type ReactNode } from 'react';
import { useSession } from '../auth/useSession';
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
  paid,
  onBack,
  children,
}: {
  label: string;
  event: { name: string; venue: string; eventDate: string };
  line: BillLine;
  total: string;
  totalLabel: string;
  /** Marks the bill as settled. */
  paid?: boolean;
  onBack: () => void;
  children: ReactNode;
}) {
  const user = useSession()?.user;

  useEffect(() => {
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && onBack();
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [onBack]);

  const row = (name: string, value: string) => (
    <tr>
      <th scope="row" className="text-muted py-1 text-left font-normal">
        {name}
      </th>
      <td className="py-1 text-right">{value}</td>
    </tr>
  );

  return (
    <div
      role="dialog"
      aria-label={label}
      className="bg-paper text-ink fixed inset-0 z-50 overflow-y-auto"
    >
      <div className="mx-auto max-w-xl px-4 py-5">
        <button
          type="button"
          onClick={onBack}
          className="bg-ink hover:bg-ink/85 min-h-11 cursor-pointer rounded-full px-6 text-sm font-semibold text-white"
        >
          Back
        </button>

        <article className="bg-card border-line mt-4 overflow-hidden rounded-2xl border shadow-sm">
          <header className="bg-ink flex items-center justify-between gap-4 px-5 py-4 text-white">
            <p className="font-display text-2xl font-extrabold">Bookit</p>
            <div className="text-right">
              <h2 className="text-lg font-bold">Your bill</h2>
              <p className="text-xs text-white/70">{formatDate(new Date().toISOString())}</p>
            </div>
          </header>

          <div className="space-y-5 p-5">
            <div className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-muted text-xs font-bold tracking-widest uppercase">Billed to</p>
                <p className="font-semibold">{user?.name}</p>
                <p className="text-muted break-all">{user?.email}</p>
              </div>
              <div className="sm:text-right">
                <p className="text-muted text-xs font-bold tracking-widest uppercase">Event</p>
                <p className="font-semibold">{event.name}</p>
                <p className="text-muted">{event.venue}</p>
                <p className="text-muted">{formatDate(event.eventDate)}</p>
              </div>
            </div>

            <table aria-label="Charges" className="w-full text-sm">
              <thead className="border-ink border-b-2">
                <tr>
                  <th scope="col" className="py-2 text-left">
                    Item
                  </th>
                  <th scope="col" className="py-2 text-right">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-line border-b">
                  <td className="py-3 pr-3">
                    <span className="block font-semibold break-words">{line.item}</span>
                    <span className="text-muted">{`${line.quantity} × ${formatMoney(line.unitPrice)}`}</span>
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">{formatMoney(total)}</td>
                </tr>
              </tbody>
              <tfoot>
                {row('Subtotal', formatMoney(total))}
                {/* Not formatMoney, which calls nothing "Free". */}
                {row('Discount', '₹0.00')}
                <tr className="border-ink border-t-2 text-xl font-extrabold">
                  <th scope="row" className="pt-3 text-left">
                    {paid ? 'Total paid' : 'Total'}
                  </th>
                  <td className="pt-3 text-right">
                    <output aria-label={totalLabel}>{formatMoney(total)}</output>
                  </td>
                </tr>
              </tfoot>
            </table>

            <section
              aria-label="Coupons and offers"
              className="border-line rounded-xl border border-dashed p-4"
            >
              <p className="text-sm font-bold">Coupons and offers</p>
              <p className="text-muted text-sm">No coupons are available right now.</p>
            </section>
          </div>
        </article>

        <div className="mt-5 space-y-4">{children}</div>
      </div>
    </div>
  );
}

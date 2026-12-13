import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { formatPrice } from '../../lib/format';

export interface Day {
  day: string;
  revenue: string;
  bookings: number;
}

const dateOf = (day: string) => new Date(`${day}T00:00:00`);
const short = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const long = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
/** Nothing earned is ₹0 here; elsewhere a price of nothing reads "Free". */
export const earned = (amount: string) => (Number(amount) ? formatPrice(amount) : '₹0');

/** The next round number up, so the scale reads 0, 5K, 10K rather than 0, 4,713, 9,426. */
function roundUp(value: number) {
  if (value <= 0) return 100;
  const size = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 5, 10].map((step) => step * size).find((step) => step >= value)!;
}

/** ₹800, ₹12K, ₹1.5L, ₹2Cr: how amounts are shortened in India. */
function compact(value: number) {
  const units: [number, string][] = [
    [1e7, 'Cr'],
    [1e5, 'L'],
    [1e3, 'K'],
  ];
  const [size, letter] = units.find(([unit]) => value >= unit) ?? [1, ''];
  return `₹${+(value / size).toFixed(2)}${letter}`;
}

/** One line for one measure. Point at it, or use the arrow keys, to read a day; or see a table. */
export function RevenueChart({ daily }: { daily: Day[] }) {
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const top = roundUp(Math.max(...daily.map((d) => Number(d.revenue))));
  const last = daily.length - 1;
  const x = (i: number) => (last ? (i / last) * 100 : 50);
  const y = (d: Day) => 100 - (Number(d.revenue) / top) * 100;
  const line = daily.map((d, i) => `${i ? 'L' : 'M'}${x(i)} ${y(d)}`).join('');
  const chosen = at === null ? undefined : daily[at];

  function point(e: PointerEvent<HTMLElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const share = (e.clientX - box.left) / box.width;
    setAt(Math.min(last, Math.max(0, Math.round(share * last))));
  }

  function keys(e: KeyboardEvent) {
    const from = at ?? last;
    const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setAt(Math.min(last, Math.max(0, to)));
  }

  return (
    <div>
      {table ? (
        <div className="bg-card border-line h-32 sm:h-40 overflow-auto rounded-xl border">
          <table aria-label="Revenue by day" className="w-full text-left text-xs tabular-nums">
            <thead className="bg-card text-muted sticky top-0">
              <tr>
                <th className="px-3 py-2">Day</th>
                <th className="px-3 py-2 text-right">Revenue</th>
                <th className="px-3 py-2 text-right">Bookings</th>
              </tr>
            </thead>
            <tbody>
              {daily.map((d) => (
                <tr key={d.day} className="border-line border-t">
                  <td className="px-3 py-1.5">{long.format(dateOf(d.day))}</td>
                  <td className="px-3 py-1.5 text-right">{earned(d.revenue)}</td>
                  <td className="px-3 py-1.5 text-right">{d.bookings}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex h-32 sm:h-40 gap-2">
          <div
            aria-hidden="true"
            className="text-muted flex flex-col justify-between pb-5 text-right text-[0.65rem] tabular-nums"
          >
            {[top, top / 2, 0].map((value) => (
              <span key={value} className="leading-none">
                {compact(value)}
              </span>
            ))}
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <div
              role="group"
              tabIndex={0}
              aria-label="Revenue by day. Use the left and right arrow keys to read each day."
              onPointerMove={point}
              onPointerDown={point}
              onPointerLeave={() => setAt(null)}
              onFocus={() => setAt((now) => now ?? last)}
              onBlur={() => setAt(null)}
              onKeyDown={keys}
              className="relative flex-1 touch-pan-y rounded-sm"
            >
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="absolute inset-0 size-full overflow-visible"
              >
                {[0, 50, 100].map((level) => (
                  <path
                    key={level}
                    d={`M0 ${level}H100`}
                    className="stroke-ink/10"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
                <path d={`${line}L${x(last)} 100L${x(0)} 100Z`} className="fill-brand/10" />
                <path
                  d={line}
                  fill="none"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  className="stroke-brand"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              {chosen && at !== null && (
                <>
                  <span
                    aria-hidden="true"
                    className="bg-ink/30 pointer-events-none absolute inset-y-0 w-px"
                    style={{ left: `${x(at)}%` }}
                  />
                  <span
                    aria-hidden="true"
                    className="bg-brand ring-card pointer-events-none absolute size-2.5 -translate-1/2 rounded-full ring-2"
                    style={{ left: `${x(at)}%`, top: `${y(chosen)}%` }}
                  />
                  <p
                    role="status"
                    aria-label="Chosen day"
                    // Slides along with the point, so it never runs off either end.
                    className="bg-ink text-paper pointer-events-none absolute -top-10 z-10 rounded-lg px-2.5 py-1.5 text-xs whitespace-nowrap shadow-lg"
                    style={{ left: `${x(at)}%`, transform: `translateX(-${x(at)}%)` }}
                  >
                    <strong className="text-sm">{earned(chosen.revenue)}</strong> ·{' '}
                    {long.format(dateOf(chosen.day))} · {chosen.bookings} booking
                    {chosen.bookings === 1 ? '' : 's'}
                  </p>
                </>
              )}
            </div>
            <div
              aria-hidden="true"
              className="text-muted flex justify-between pt-1.5 text-[0.65rem]"
            >
              {[0, Math.round(last / 2), last].map((i) => (
                <span key={i}>{short.format(dateOf(daily[i]!.day))}</span>
              ))}
            </div>
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => setTable(!table)}
        className="text-muted hover:text-ink mt-2 cursor-pointer text-xs font-semibold"
      >
        {table ? 'Show as chart' : 'Show as table'}
      </button>
    </div>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../../api/client';
import { api } from '../../api/endpoints';
import { ErrorState, Loading, Notice } from '../../components/states';
import { formatDate, formatMoney, hasStarted, multiplyMoney } from '../../lib/format';
import type { PaymentToken, EventDetails, SeatMap } from '../../lib/types';
import { EventImage } from '../events/EventImage';
import { Checkout } from './Checkout';
import { usePaymentProvider } from './usePaymentProvider';

// Mirrors the API limit in bookings.validators.ts.
const MAX_SEATS = 10;

/** Front to back, then left to right. */
const bySeat = (a: string, b: string) => {
  const key = (seat: string) => {
    const [, row = '', number = ''] = /^([A-Z]+)(\d+)$/.exec(seat) ?? [];
    return `${row.length}${row}${number.padStart(3, '0')}`;
  };
  return key(a).localeCompare(key(b));
};

/** Label, three seats, aisle, six, aisle, three, label. Shares of the width, so it always fits. */
const COLUMNS =
  'var(--label) repeat(3, minmax(0, 1fr)) var(--aisle) repeat(6, minmax(0, 1fr)) var(--aisle) repeat(3, minmax(0, 1fr)) var(--end)';

/** Phones give the space to the seats: narrow labels and aisles, and no right-hand letters. */
const SPACING =
  '[--aisle:0.3rem] [--end:0px] [--label:0.8rem] sm:[--aisle:0.9rem] sm:[--end:1.5rem] sm:[--label:1.5rem]';

/** The grid column of seat 1 to 12: after the row label, stepping over the two aisles. */
const column = (number: number) => number + 1 + (number > 3 ? 1 : 0) + (number > 9 ? 1 : 0);

/** A chair seen from the front: a rounded back over a flat base. */
const chair = 'aspect-square w-full rounded-t-lg rounded-b-sm border border-b-4';

function Hall({
  map,
  chosen,
  onToggle,
}: {
  map: SeatMap;
  chosen: string[];
  onToggle: (seat: string) => void;
}) {
  const taken = new Set(map.taken);
  const [large, setLarge] = useState(false);
  return (
    <>
      <div className="mb-2 flex justify-end sm:hidden">
        <button
          type="button"
          aria-pressed={large}
          onClick={() => setLarge(!large)}
          className="border-line aria-pressed:border-brand aria-pressed:text-brand min-h-9 cursor-pointer rounded-full border px-3 text-xs font-semibold"
        >
          Larger seats
        </button>
      </div>
      <div className="max-h-[34rem] overflow-auto py-1">
        <div
          role="group"
          aria-label="Seats"
          className={`mx-auto w-full max-w-xl space-y-1 sm:space-y-2 ${large ? 'min-w-[34rem]' : ''}`}
        >
          {map.rows.map((row) => (
            <div
              key={row.label}
              className={`grid items-center gap-0.5 sm:gap-1.5 ${SPACING}`}
              style={{ gridTemplateColumns: COLUMNS }}
            >
              <span className="text-muted text-center text-xs font-semibold">{row.label}</span>
              {Array.from({ length: row.seats }, (_, i) => {
                const seat = `${row.label}${i + 1}`;
                const gone = taken.has(seat);
                const picked = chosen.includes(seat);
                return (
                  <button
                    key={seat}
                    type="button"
                    aria-label={gone ? `Seat ${seat}, taken` : `Seat ${seat}`}
                    aria-pressed={picked}
                    title={seat}
                    disabled={gone}
                    onClick={() => onToggle(seat)}
                    style={{ gridColumn: column(i + 1) }}
                    className={`${chair} text-[0.55rem] leading-none font-semibold transition-transform sm:text-[0.7rem] ${
                      gone
                        ? 'border-transparent bg-black/20 text-transparent'
                        : picked
                          ? 'border-brand bg-brand -translate-y-0.5 cursor-pointer text-white shadow-md'
                          : 'border-brand/40 text-ink/60 hover:border-brand hover:bg-brand/10 cursor-pointer bg-white'
                    }`}
                  >
                    {i + 1}
                  </button>
                );
              })}
              <span
                className="text-muted hidden text-center text-xs font-semibold sm:block"
                style={{ gridColumn: 16 }}
              >
                {row.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

/** A curved screen with its light falling towards the seats. */
const Screen = () => (
  <div className="mx-auto mb-4 max-w-xl text-center">
    <svg viewBox="0 0 400 46" className="w-full" aria-hidden="true">
      <defs>
        <linearGradient id="screen-light" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-brand)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--color-brand)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M20 20 Q200 -6 380 20 L400 46 L0 46Z" fill="url(#screen-light)" />
      <path
        d="M20 20 Q200 -6 380 20"
        fill="none"
        stroke="var(--color-brand)"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </svg>
    <p className="text-muted -mt-3 text-xs font-bold tracking-[0.5em] uppercase">Screen</p>
  </div>
);

const Key = ({ label, look }: { label: string; look: string }) => (
  <li className="flex items-center gap-2">
    <span aria-hidden="true" className={`size-5 rounded-md border ${look}`} />
    {label}
  </li>
);

/** Pick seats under the screen, with the film and what it will cost alongside. */
export function SeatBooking({ event }: { event: EventDetails }) {
  const queryClient = useQueryClient();
  // Looked up now, so the right checkout opens at once.
  usePaymentProvider();
  const [picked, setPicked] = useState<string[]>([]);
  const [full, setFull] = useState(false);
  const [paying, setPaying] = useState(false);
  const map = useQuery({ queryKey: ['seats', event.id], queryFn: () => api.seatMap(event.id) });
  // A seat somebody else has taken since it was picked is no longer chosen.
  const chosen = picked.filter((seat) => !map.data?.taken.includes(seat)).sort(bySeat);
  // One key per intended order, so retrying after a lost response cannot book twice.
  const attempt = useRef<{ seats: string; key: string } | null>(null);

  const booking = useMutation({
    mutationFn: ({ seats, payment }: { seats: string[]; payment?: PaymentToken }) => {
      if (attempt.current?.seats !== seats.join()) {
        attempt.current = { seats: seats.join(), key: crypto.randomUUID() };
      }
      return api.bookSeats(event.id, seats, attempt.current.key, payment);
    },
    // The order itself is no longer possible, so go back and choose again.
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'SEAT_TAKEN') setPaying(false);
    },
    onSettled: () =>
      Promise.all(
        ['events', 'event', 'bookings', 'seats'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });

  function toggle(seat: string) {
    const has = chosen.includes(seat);
    setFull(!has && chosen.length >= MAX_SEATS);
    if (has) setPicked(chosen.filter((s) => s !== seat));
    else if (chosen.length < MAX_SEATS) setPicked([...chosen, seat]);
  }

  const total = chosen.length ? formatMoney(multiplyMoney(event.ticketPrice, chosen.length)) : '—';
  const confirmed = booking.data;

  return (
    <div className="mt-4 grid gap-3 sm:mt-6 sm:gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <aside aria-label="Booking summary" className="panel h-fit p-3 sm:p-5">
        {/* Side by side on a phone, so the hall is not pushed off the screen. */}
        <div className="flex gap-4 lg:block">
          <EventImage
            cover={event.cover}
            seed={event.eventCode}
            name={event.name}
            category={event.category}
            className="h-fit w-16 shrink-0 rounded-lg sm:w-24 sm:rounded-xl lg:w-full"
          />
          <div className="min-w-0">
            <h1 className="text-xl break-words sm:text-3xl lg:mt-4">{event.name}</h1>
            <dl className="mt-2 space-y-1 text-sm">
              <dt className="sr-only">When</dt>
              <dd>{formatDate(event.eventDate)}</dd>
              <dt className="sr-only">Where</dt>
              <dd>{event.venue}</dd>
            </dl>
          </div>
        </div>
        {/* On a phone the bar under the hall carries the total. */}
        <div className="border-line mt-4 hidden border-t pt-4 text-sm lg:block">
          <h2 className="mb-2 text-lg">Booking summary</h2>
          <p className="flex justify-between">
            <span>Tickets ({chosen.length})</span>
            <span>{total}</span>
          </p>
          <p className="mt-2 flex justify-between text-base font-bold">
            <span>Total</span>
            <output aria-label="Total price">{total}</output>
          </p>
          <p className="text-muted mt-1 text-xs">{formatMoney(event.ticketPrice)} a seat</p>
        </div>
        <p className="text-muted mt-4 hidden text-sm leading-relaxed lg:block">
          {event.description}
        </p>
      </aside>

      <section aria-label="Seat selection" className="panel min-w-0 p-2 sm:p-6">
        {confirmed ? (
          <div role="status" className="mx-auto max-w-sm space-y-4 py-8">
            <h3 className="text-moss text-3xl font-extrabold">You’re going!</h3>
            <dl className="panel grid grid-cols-2 gap-y-2 p-4 text-sm">
              <dt className="text-muted">Reference</dt>
              <dd className="text-right font-mono">{confirmed.id.slice(0, 8).toUpperCase()}</dd>
              <dt className="text-muted">Seats</dt>
              <dd className="text-right font-semibold">{confirmed.seats?.join(', ')}</dd>
              <dt className="text-muted">Total</dt>
              <dd className="text-right font-semibold">{formatMoney(confirmed.totalPrice)}</dd>
              {confirmed.paymentReference && (
                <>
                  <dt className="text-muted">Payment</dt>
                  <dd className="text-right font-mono">{confirmed.paymentReference}</dd>
                </>
              )}
            </dl>
            <Link to="/bookings" className="btn-secondary w-full">
              View my bookings
            </Link>
          </div>
        ) : hasStarted(event.eventDate) ? (
          <Notice tone="error">This event has started.</Notice>
        ) : map.isPending ? (
          <Loading label="Loading seats" />
        ) : map.isError ? (
          <ErrorState error={map.error} onRetry={() => void map.refetch()} />
        ) : (
          <>
            <Screen />
            {event.availableSeats === 0 && <Notice tone="error">This event is sold out.</Notice>}
            <Hall map={map.data} chosen={chosen} onToggle={toggle} />
            <ul className="text-muted mt-4 flex flex-wrap justify-center gap-6 text-sm">
              <Key label="Available" look="border-ink/60 bg-white" />
              <Key label="Selected" look="border-brand bg-brand" />
              <Key label="Unavailable" look="border-transparent bg-black/25" />
            </ul>
            {full && (
              <p className="text-flame-dark mt-3 text-center text-sm">
                You can book up to {MAX_SEATS} seats at a time.
              </p>
            )}
            {!paying && booking.isError && <Notice tone="error">{booking.error.message}</Notice>}
            {/* Stays in reach on a phone while the hall scrolls past. */}
            <div className="border-line bg-card sticky bottom-0 z-10 mt-4 flex flex-wrap items-center gap-2 border-t py-3 max-sm:flex-nowrap sm:gap-3">
              <p
                role="status"
                aria-label="Chosen seats"
                className="border-line flex min-h-10 min-w-0 items-center rounded-xl border px-3 py-1 text-sm font-semibold max-sm:flex-1"
              >
                <span className="line-clamp-2">
                  {chosen.length ? chosen.join(', ') : 'No seats chosen'}
                </span>
              </p>
              {chosen.length > 0 && (
                <button
                  type="button"
                  aria-label="Clear seats"
                  onClick={() => {
                    setPicked([]);
                    setFull(false);
                  }}
                  className="size-8 shrink-0 cursor-pointer rounded-full text-xl hover:bg-black/5"
                >
                  ×
                </button>
              )}
              <span
                aria-hidden="true"
                className="font-display ml-auto text-lg font-bold whitespace-nowrap sm:text-2xl"
              >
                {total}
              </span>
              <button
                type="button"
                className="btn bg-brand hover:bg-brand/90 shrink-0 px-4 text-white"
                disabled={!chosen.length || booking.isPending}
                onClick={() => {
                  booking.reset();
                  if (Number(event.ticketPrice) > 0) setPaying(true);
                  else booking.mutate({ seats: chosen });
                }}
              >
                {booking.isPending ? 'Booking…' : 'Book seats'}
              </button>
            </div>
          </>
        )}
      </section>
      {paying && !confirmed && chosen.length > 0 && (
        <Checkout
          amount={multiplyMoney(event.ticketPrice, chosen.length)}
          order={{ eventId: event.id, booking: { seats: chosen } }}
          pending={booking.isPending}
          error={booking.error}
          onPay={(payment) => booking.mutate({ seats: chosen, payment })}
          onClose={() => setPaying(false)}
        />
      )}
    </div>
  );
}

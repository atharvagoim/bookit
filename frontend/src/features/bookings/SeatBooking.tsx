import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../../api/client';
import { api } from '../../api/endpoints';
import { ErrorState, Loading, Notice } from '../../components/states';
import { formatDate, formatMoney, hasStarted, multiplyMoney } from '../../lib/format';
import type { EventDetails, SeatMap } from '../../lib/types';
import { EventImage } from '../events/EventImage';
import { Checkout } from './Checkout';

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

/** Aisles after the third and ninth seat: blocks of three, six and three. */
const afterAisle = (number: number) => (number === 4 || number === 10 ? 'ml-3 sm:ml-8' : '');

const seatBox = 'size-5 shrink-0 rounded-md border sm:size-7';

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
  return (
    <div className="max-h-[32rem] overflow-auto py-2">
      <div role="group" aria-label="Seats" className="mx-auto w-max space-y-1.5 sm:space-y-2.5">
        {map.rows.map((row) => (
          <div key={row.label} className="flex items-center gap-1 sm:gap-2">
            <span className="text-muted w-6 text-xs font-semibold sm:w-10">{row.label}</span>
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
                  className={`${seatBox} ${afterAisle(i + 1)} ${
                    gone
                      ? 'border-transparent bg-black/25'
                      : picked
                        ? 'border-brand bg-brand cursor-pointer'
                        : 'border-ink/60 hover:border-brand hover:bg-brand/10 cursor-pointer bg-white'
                  }`}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

const Key = ({ label, look }: { label: string; look: string }) => (
  <li className="flex items-center gap-2">
    <span aria-hidden="true" className={`size-5 rounded-md border ${look}`} />
    {label}
  </li>
);

/** Pick seats under the screen, with the film and what it will cost alongside. */
export function SeatBooking({ event }: { event: EventDetails }) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<string[]>([]);
  const [full, setFull] = useState(false);
  const [paying, setPaying] = useState(false);
  const map = useQuery({ queryKey: ['seats', event.id], queryFn: () => api.seatMap(event.id) });
  // A seat somebody else has taken since it was picked is no longer chosen.
  const chosen = picked.filter((seat) => !map.data?.taken.includes(seat)).sort(bySeat);
  // One key per intended order, so retrying after a lost response cannot book twice.
  const attempt = useRef<{ seats: string; key: string } | null>(null);

  const booking = useMutation({
    mutationFn: ({ seats, payment }: { seats: string[]; payment?: string }) => {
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

  const total = formatMoney(multiplyMoney(event.ticketPrice, chosen.length));
  const confirmed = booking.data;

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[18rem_1fr]">
      <aside aria-label="Booking summary" className="panel h-fit p-5">
        <EventImage
          seed={event.eventCode}
          name={event.name}
          category={event.category}
          className="mx-auto w-40 rounded-xl lg:w-full"
        />
        <h1 className="mt-4 text-3xl">{event.name}</h1>
        <dl className="mt-3 space-y-1 text-sm">
          <dt className="sr-only">When</dt>
          <dd>{formatDate(event.eventDate)}</dd>
          <dt className="sr-only">Where</dt>
          <dd>{event.venue}</dd>
        </dl>
        <div className="border-line mt-4 border-t pt-4 text-sm">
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
        <p className="text-muted mt-4 text-sm leading-relaxed">{event.description}</p>
      </aside>

      <section aria-label="Seat selection" className="panel min-w-0 p-4 sm:p-6">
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
            <div className="mx-auto mb-6 max-w-lg text-center">
              <div className="from-brand/80 to-brand/25 rounded-[50%_50%_8px_8px/100%_100%_8px_8px] bg-linear-to-b py-3 shadow-[0_14px_28px_-10px] shadow-brand/50">
                <span className="text-sm font-bold tracking-[0.5em] text-white uppercase">
                  Screen
                </span>
              </div>
            </div>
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
            <div className="border-line mt-5 flex flex-wrap items-center gap-3 border-t pt-4">
              <p
                role="status"
                aria-label="Chosen seats"
                className="border-line flex min-h-10 items-center gap-2 rounded-xl border px-3 text-sm font-semibold"
              >
                {chosen.length ? chosen.join(', ') : 'No seats chosen'}
              </p>
              {chosen.length > 0 && (
                <button
                  type="button"
                  aria-label="Clear seats"
                  onClick={() => {
                    setPicked([]);
                    setFull(false);
                  }}
                  className="size-8 cursor-pointer rounded-full text-xl hover:bg-black/5"
                >
                  ×
                </button>
              )}
              <span aria-hidden="true" className="font-display ml-auto text-2xl font-bold">
                {total}
              </span>
              <button
                type="button"
                className="btn bg-brand hover:bg-brand/90 text-white"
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
          pending={booking.isPending}
          error={booking.error}
          onPay={(payment) => booking.mutate({ seats: chosen, payment })}
          onClose={() => setPaying(false)}
        />
      )}
    </div>
  );
}

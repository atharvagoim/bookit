import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/endpoints';
import { Notice } from '../../components/states';
import { Checkout } from './Checkout';
import { formatDate, formatMoney, hasStarted, multiplyMoney } from '../../lib/format';
import type { EventDetails } from '../../lib/types';

// Mirrors the API limit in bookings.validators.ts.
const MAX_TICKETS_PER_BOOKING = 10;

export function BookingForm({ event }: { event: EventDetails }) {
  const [tickets, setTickets] = useState(1);
  const [paying, setPaying] = useState(false);
  const queryClient = useQueryClient();
  // One key per intended order, so retrying after a lost response cannot book twice.
  const attempt = useRef<{ tickets: number; key: string } | null>(null);

  const booking = useMutation({
    mutationFn: ({ quantity, payment }: { quantity: number; payment?: string }) => {
      if (attempt.current?.tickets !== quantity) {
        attempt.current = { tickets: quantity, key: crypto.randomUUID() };
      }
      return api.book(event.id, quantity, attempt.current.key, payment);
    },
    onSuccess: () => {
      attempt.current = null;
    },
    onSettled: () =>
      Promise.all(
        ['events', 'event', 'bookings'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });

  if (booking.isSuccess) {
    const confirmed = booking.data;
    return (
      <div role="status" className="space-y-4">
        <h3 className="text-moss text-2xl font-extrabold">You’re going!</h3>
        <dl className="panel grid grid-cols-2 gap-y-2 p-4 text-sm">
          <dt className="text-muted">Reference</dt>
          <dd className="text-right font-mono">{confirmed.id.slice(0, 8).toUpperCase()}</dd>
          <dt className="text-muted">Tickets</dt>
          <dd className="text-right font-semibold">{confirmed.tickets}</dd>
          <dt className="text-muted">Total</dt>
          <dd className="text-right font-semibold">{formatMoney(confirmed.totalPrice)}</dd>
          <dt className="text-muted">When</dt>
          <dd className="text-right">{formatDate(confirmed.event.eventDate)}</dd>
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
    );
  }

  if (hasStarted(event.eventDate)) return <Notice tone="error">This event has started.</Notice>;
  if (event.availableSeats === 0) return <Notice tone="error">This event is sold out.</Notice>;

  const max = Math.min(event.availableSeats, MAX_TICKETS_PER_BOOKING);
  const valid = Number.isInteger(tickets) && tickets >= 1 && tickets <= max;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid || booking.isPending) return;
    booking.reset();
    if (Number(event.ticketPrice) > 0) setPaying(true);
    else booking.mutate({ quantity: tickets });
  }

  return (
    <>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div>
          <label htmlFor={`tickets-${event.id}`} className="mb-1.5 block text-sm font-semibold">
            Number of tickets
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-secondary w-12"
              aria-label="One ticket fewer"
              disabled={!(tickets > 1)}
              onClick={() => setTickets(Math.min(max, Math.floor(tickets) - 1))}
            >
              −
            </button>
            <input
              id={`tickets-${event.id}`}
              className="input text-center"
              type="number"
              inputMode="numeric"
              min={1}
              max={max}
              step={1}
              value={Number.isNaN(tickets) ? '' : tickets}
              onChange={(e) => setTickets(e.target.valueAsNumber)}
            />
            <button
              type="button"
              className="btn-secondary w-12"
              aria-label="One ticket more"
              disabled={tickets >= max}
              onClick={() => setTickets(Math.max(1, Math.floor(tickets || 0) + 1))}
            >
              +
            </button>
          </div>
          {!valid && (
            <p className="text-flame-dark mt-1 text-sm">Choose a whole number from 1 to {max}.</p>
          )}
        </div>

        <div className="border-line flex items-baseline justify-between border-t-2 border-dashed pt-4">
          <span className="text-muted text-sm">
            {valid ? `${tickets} × ${formatMoney(event.ticketPrice)}` : 'Total'}
          </span>
          <output aria-label="Total price" className="font-display text-2xl font-extrabold">
            {valid ? formatMoney(multiplyMoney(event.ticketPrice, tickets)) : '—'}
          </output>
        </div>

        {!paying && booking.isError && <Notice tone="error">{booking.error.message}</Notice>}

        <button type="submit" className="btn-primary w-full" disabled={!valid || booking.isPending}>
          {booking.isPending ? 'Booking…' : 'Confirm booking'}
        </button>
      </form>
      {paying && (
        <Checkout
          amount={multiplyMoney(event.ticketPrice, tickets)}
          pending={booking.isPending}
          error={booking.error}
          onPay={(payment) => booking.mutate({ quantity: tickets, payment })}
          onClose={() => setPaying(false)}
        />
      )}
    </>
  );
}

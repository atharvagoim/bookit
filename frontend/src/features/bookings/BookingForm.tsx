import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/endpoints';
import { Notice } from '../../components/states';
import { Checkout } from './Checkout';
import { usePaymentProvider } from './usePaymentProvider';
import { formatDate, formatMoney, formatPrice, hasStarted, multiplyMoney } from '../../lib/format';
import { hasTiers } from '../../lib/ground';
import type { PaymentToken, EventDetails } from '../../lib/types';

// Mirrors the API limit in bookings.validators.ts.
const MAX_TICKETS_PER_BOOKING = 10;

export function BookingForm({ event }: { event: EventDetails }) {
  const [tickets, setTickets] = useState(1);
  const [paying, setPaying] = useState(false);
  const [code, setCode] = useState<string>();
  const tiered = hasTiers(event);
  const types = useQuery({
    queryKey: ['stands', event.id],
    queryFn: () => api.stands(event.id),
    enabled: tiered,
    retry: false,
  });
  // The cheapest is listed last, and is where the choice starts. Without the list, the event's
  // own price applies and the booking goes by number alone.
  const offered = types.data?.stands ?? [];
  const tier = offered.find((s) => s.code === code && s.available > 0) ?? offered.at(-1);
  const price = tier?.price ?? event.ticketPrice;
  const queryClient = useQueryClient();
  // Looked up now, so the right checkout opens at once.
  usePaymentProvider();
  // One key per intended order, so retrying after a lost response cannot book twice.
  const attempt = useRef<{ tickets: number; tier?: string; key: string } | null>(null);

  const booking = useMutation({
    mutationFn: ({ quantity, payment }: { quantity: number; payment?: PaymentToken }) => {
      if (attempt.current?.tickets !== quantity || attempt.current.tier !== tier?.code) {
        attempt.current = { tickets: quantity, tier: tier?.code, key: crypto.randomUUID() };
      }
      const { key } = attempt.current;
      return tier
        ? api.bookStand(event.id, tier.code, quantity, key, payment)
        : api.book(event.id, quantity, key, payment);
    },
    onSuccess: () => {
      attempt.current = null;
    },
    onSettled: () =>
      Promise.all(
        ['events', 'event', 'bookings', 'stands'].map((key) =>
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

  const max = Math.min(tier?.available ?? event.availableSeats, MAX_TICKETS_PER_BOOKING);
  const valid = Number.isInteger(tickets) && tickets >= 1 && tickets <= max;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid || booking.isPending) return;
    booking.reset();
    if (Number(price) > 0) setPaying(true);
    else booking.mutate({ quantity: tickets });
  }

  return (
    <>
      <form onSubmit={submit} noValidate className="space-y-4">
        {tier && (
          <div role="group" aria-label="Ticket type" className="space-y-2">
            <p className="text-sm font-semibold">Ticket type</p>
            {offered.map((s) => (
              <button
                key={s.code}
                type="button"
                aria-pressed={s.code === tier.code}
                disabled={s.available === 0}
                onClick={() => {
                  setCode(s.code);
                  setTickets(1);
                }}
                className="border-line aria-pressed:border-brand aria-pressed:bg-brand/10 flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 text-sm disabled:cursor-default disabled:opacity-50"
              >
                <span className="font-semibold">{s.name}</span>
                <span>{s.available ? formatPrice(s.price) : 'Sold out'}</span>
              </button>
            ))}
          </div>
        )}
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
            {valid ? `${tickets} × ${formatMoney(price)}` : 'Total'}
          </span>
          <output aria-label="Total price" className="font-display text-2xl font-extrabold">
            {valid ? formatMoney(multiplyMoney(price, tickets)) : '—'}
          </output>
        </div>

        {!paying && booking.isError && <Notice tone="error">{booking.error.message}</Notice>}

        <button type="submit" className="btn-primary w-full" disabled={!valid || booking.isPending}>
          {booking.isPending ? 'Booking…' : 'Confirm booking'}
        </button>
      </form>
      {paying && (
        <Checkout
          amount={multiplyMoney(price, tickets)}
          order={{ eventId: event.id, booking: { tickets, stand: tier?.code } }}
          pending={booking.isPending}
          error={booking.error}
          onPay={(payment) => booking.mutate({ quantity: tickets, payment })}
          onClose={() => setPaying(false)}
        />
      )}
    </>
  );
}

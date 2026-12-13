import { Icon } from '../../components/Icon';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { ApiError } from '../../api/client';
import { api } from '../../api/endpoints';
import { ErrorState, Loading, Notice } from '../../components/states';
import { formatDate, formatMoney, formatPrice, hasStarted, multiplyMoney } from '../../lib/format';
import type { PaymentToken, EventDetails } from '../../lib/types';
import { EventImage } from '../events/EventImage';
import { Checkout } from './Checkout';
import { keptChoice, useGuest } from './guest';
import { PaidBill } from './PaidBill';
import { usePaymentProvider } from './usePaymentProvider';
import { GroundMap, STAND_COLOURS } from './GroundMap';

// Mirrors the API limit in bookings.validators.ts.
const MAX_TICKETS = 10;

/** Pick a stand from the list or the map, say how many, and seats in it are assigned. */
export function StandBooking({ event }: { event: EventDetails }) {
  const queryClient = useQueryClient();
  const { guest, signInFirst } = useGuest(event.id);
  // Looked up now, so the right checkout opens at once.
  usePaymentProvider();
  const kept = keptChoice<{ code: string; tickets: number }>(event.id);
  const [code, setCode] = useState(kept?.code);
  const [wanted, setWanted] = useState(kept?.tickets ?? 1);
  const [paying, setPaying] = useState(false);
  const map = useQuery({ queryKey: ['stands', event.id], queryFn: () => api.stands(event.id) });
  // One key per intended order, so retrying after a lost response cannot book twice.
  const attempt = useRef<{ order: string; key: string } | null>(null);

  const booking = useMutation({
    mutationFn: (order: { stand: string; tickets: number; payment?: PaymentToken }) => {
      const id = `${order.stand}:${order.tickets}`;
      if (attempt.current?.order !== id) attempt.current = { order: id, key: crypto.randomUUID() };
      const { key } = attempt.current;
      return api.bookStand(event.id, order.stand, order.tickets, key, order.payment);
    },
    // The order itself is no longer possible, so go back and choose again.
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'STAND_FULL') setPaying(false);
    },
    onSettled: () =>
      Promise.all(
        ['events', 'event', 'bookings', 'stands'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });

  const stand = map.data?.stands.find((s) => s.code === code && s.available > 0);
  const most = stand ? Math.min(stand.available, MAX_TICKETS) : 0;
  const tickets = Math.min(wanted, most);
  const total = stand ? formatMoney(multiplyMoney(stand.price, tickets)) : '';
  const confirmed = booking.data;

  return (
    <div className="mt-5 grid items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)_17rem] lg:grid-rows-[auto_1fr]">
      <section aria-label="Match" className="panel p-5 lg:col-start-1 lg:row-start-1">
        <div className="flex gap-4 lg:block">
          <EventImage
            cover={event.cover}
            seed={event.eventCode}
            name={event.name}
            category={event.category}
            className="h-fit w-24 shrink-0 rounded-xl lg:mx-auto lg:w-32"
          />
          <div className="min-w-0">
            <h1 className="text-2xl break-words sm:text-3xl lg:mt-4">{event.name}</h1>
            <p className="mt-2 text-sm">
              <Icon name="calendar" className="mr-1.5" />
              {formatDate(event.eventDate)}
            </p>
            <p className="text-sm">
              <Icon name="pin" className="mr-1.5" />
              {event.venue}
            </p>
          </div>
        </div>
      </section>

      <section
        aria-label="Ground"
        className="panel min-w-0 p-3 sm:p-4 lg:col-start-2 lg:row-span-2 lg:row-start-1"
      >
        {map.isPending ? (
          <Loading label="Loading the ground" />
        ) : map.isError ? (
          <ErrorState error={map.error} onRetry={() => void map.refetch()} />
        ) : (
          <GroundMap
            ground={map.data.ground as 'cricket' | 'football'}
            stands={map.data.stands}
            chosen={code}
            onChoose={setCode}
          />
        )}
        {event.description && <p className="text-muted mt-3 text-sm">{event.description}</p>}
      </section>

      <section aria-label="Stands" className="panel p-3 lg:col-start-1 lg:row-start-2">
        {map.data && (
          <div role="group" aria-label="Select a stand" className="space-y-1">
            <p className="mb-2 font-bold">Select a stand</p>
            {map.data.stands.map((s) => (
              <button
                key={s.code}
                type="button"
                aria-pressed={s.code === code}
                disabled={s.available === 0}
                onClick={() => setCode(s.code)}
                className="aria-pressed:bg-brand/15 enabled:hover:bg-brand/10 flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left text-sm disabled:cursor-default disabled:opacity-50"
              >
                <span
                  aria-hidden="true"
                  className="size-4 shrink-0 rounded"
                  style={{ background: STAND_COLOURS[s.code] }}
                />
                <span className="flex-1 font-semibold">{s.name}</span>
                <span>{s.available ? formatPrice(s.price) : 'Sold out'}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <aside
        aria-label="Your selection"
        className="panel p-5 lg:col-start-3 lg:row-span-2 lg:row-start-1"
      >
        {confirmed ? (
          <PaidBill
            booking={confirmed}
            onBack={() => {
              booking.reset();
              setPaying(false);
            }}
          />
        ) : hasStarted(event.eventDate) ? (
          <Notice tone="error">This event has started.</Notice>
        ) : (
          <>
            <h2 className="mb-3 text-2xl">Your selection</h2>
            {!stand ? (
              <p className="text-muted text-sm">Choose a stand from the list or the map.</p>
            ) : (
              <>
                <p className="border-line flex justify-between rounded-xl border p-3 font-bold">
                  <span>{stand.name}</span>
                  <span>{formatPrice(stand.price)}</span>
                </p>
                <div role="group" aria-label="Number of tickets" className="mt-4">
                  <p className="mb-2 text-sm font-bold">No. of tickets</p>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      className="btn-secondary w-12"
                      aria-label="One ticket fewer"
                      disabled={tickets <= 1}
                      onClick={() => setWanted(tickets - 1)}
                    >
                      −
                    </button>
                    <output
                      aria-label="Tickets chosen"
                      className="font-display w-12 text-center text-2xl font-bold"
                    >
                      {tickets}
                    </output>
                    <button
                      type="button"
                      className="btn-secondary w-12"
                      aria-label="One ticket more"
                      disabled={tickets >= most}
                      onClick={() => setWanted(tickets + 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="border-line mt-4 border-t pt-4">
                  <p className="flex justify-between text-sm">
                    <span>Tickets ({tickets})</span>
                    <span>{total}</span>
                  </p>
                  <p className="mt-2 flex justify-between text-lg font-bold">
                    <span>Total</span>
                    <output aria-label="Total price">{total}</output>
                  </p>
                </div>
              </>
            )}
            {!paying && booking.isError && <Notice tone="error">{booking.error.message}</Notice>}
            <button
              type="button"
              className="btn bg-brand hover:bg-brand/90 mt-4 w-full text-white"
              disabled={!stand || booking.isPending}
              onClick={() => {
                if (!stand) return;
                if (guest) return signInFirst({ code: stand.code, tickets });
                booking.reset();
                if (Number(stand.price) > 0) setPaying(true);
                else booking.mutate({ stand: stand.code, tickets });
              }}
            >
              {guest ? 'Sign in to book' : booking.isPending ? 'Booking…' : 'Book tickets'}
            </button>
            <p className="text-muted mt-2 text-xs">Seat numbers are assigned when you book.</p>
          </>
        )}
      </aside>
      {paying && !confirmed && stand && (
        <Checkout
          amount={multiplyMoney(stand.price, tickets)}
          order={{ eventId: event.id, booking: { stand: stand.code, tickets } }}
          event={event}
          line={{ item: stand.name, quantity: tickets, unitPrice: stand.price }}
          pending={booking.isPending}
          error={booking.error}
          onPay={(payment) => booking.mutate({ stand: stand.code, tickets, payment })}
          onClose={() => setPaying(false)}
        />
      )}
    </div>
  );
}

import { Icon } from '../components/Icon';
import { seatSummary } from '../lib/ground';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api/endpoints';
import { Dialog } from '../components/Dialog';
import { EmptyState, ErrorState, Loading, Notice } from '../components/states';
import { useSession } from '../features/auth/useSession';
import { Ticket } from '../features/bookings/Ticket';
import { EventImage } from '../features/events/EventImage';
import { formatDate, formatMoney } from '../lib/format';
import type { Booking } from '../lib/types';

export function MyBookingsPage() {
  const queryClient = useQueryClient();
  const bookings = useQuery({ queryKey: ['bookings'], queryFn: api.myBookings });
  const [pending, setPending] = useState<Booking | null>(null);
  const [viewing, setViewing] = useState<Booking | null>(null);
  const holder = useSession()?.user.name;

  const cancel = useMutation({
    mutationFn: (id: string) => api.cancelBooking(id),
    onSettled: async () => {
      setPending(null);
      await Promise.all(
        ['bookings', 'events', 'event'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });

  if (bookings.isPending) return <Loading label="Loading your bookings" />;
  if (bookings.isError) {
    return <ErrorState error={bookings.error} onRetry={() => void bookings.refetch()} />;
  }

  return (
    <section className="mx-auto max-w-3xl">
      <h1 className="mb-6 text-3xl font-extrabold">My bookings</h1>
      <div className="mb-4 empty:mb-0">
        {cancel.isSuccess && (
          <Notice tone="success">Booking cancelled. The seats are back on sale.</Notice>
        )}
        {cancel.isError && <Notice tone="error">{cancel.error.message}</Notice>}
      </div>

      {bookings.data.length === 0 ? (
        <EmptyState title="No bookings yet">
          <p>Your tickets will appear here.</p>
          <Link to="/events" className="btn-primary">
            Find an event
          </Link>
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {bookings.data.map((booking) => {
            const cancelled = booking.status === 'cancelled';
            return (
              <li
                key={booking.id}
                className="panel hover:border-ink/25 relative flex items-center gap-4 p-3 transition-shadow hover:shadow-md"
              >
                <EventImage
                  cover={booking.event.cover}
                  seed={booking.event.eventCode}
                  name={booking.event.name}
                  category={booking.event.category}
                  className={`h-fit w-14 shrink-0 rounded-lg ${cancelled ? 'opacity-60 grayscale' : ''}`}
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <h2
                    className={`truncate font-sans text-base font-semibold tracking-normal normal-case [font-stretch:100%] ${cancelled ? 'text-muted' : ''}`}
                  >
                    {booking.event.name}
                  </h2>
                  <p className="text-muted truncate text-xs">
                    <Icon name="calendar" className="mr-1.5" />
                    {formatDate(booking.event.eventDate)} · {booking.event.venue}
                  </p>
                  <p className="text-muted truncate text-xs">
                    <Icon name="ticket" className="mr-1.5" />
                    {booking.tickets} ticket{booking.tickets > 1 ? 's' : ''} ·{' '}
                    {booking.seats?.length ? `${seatSummary(booking)} · ` : ''}
                    <strong className="text-ink font-semibold">
                      {formatMoney(booking.totalPrice)}
                    </strong>
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${cancelled ? 'bg-ink/5 text-muted' : 'bg-moss/10 text-moss'}`}
                  >
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                    {booking.status}
                    {booking.refunded && ' · refunded'}
                  </span>
                  {booking.cancellable && (
                    <button
                      type="button"
                      // Above the row's own button, which covers everything else.
                      className="text-muted hover:text-flame-dark relative z-10 min-h-8 cursor-pointer px-1 text-xs font-semibold underline-offset-4 hover:underline"
                      aria-label={`Cancel booking for ${booking.event.name}`}
                      onClick={() => setPending(booking)}
                    >
                      Cancel
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={`View ticket for ${booking.event.name}`}
                  onClick={() => setViewing(booking)}
                  className="absolute inset-0 cursor-pointer rounded-2xl"
                />
              </li>
            );
          })}
        </ul>
      )}

      {viewing && (
        <Dialog title="Your ticket" bare onClose={() => setViewing(null)}>
          <Ticket booking={viewing} holder={holder} />
        </Dialog>
      )}

      {pending && (
        <Dialog title="Cancel this booking?" onClose={() => setPending(null)}>
          <p className="text-muted">
            {pending.tickets} ticket(s) for {pending.event.name} will be released.
          </p>
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" className="btn-secondary" onClick={() => setPending(null)}>
              Keep booking
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={cancel.isPending}
              onClick={() => cancel.mutate(pending.id)}
            >
              {cancel.isPending ? 'Cancelling…' : 'Yes, cancel'}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

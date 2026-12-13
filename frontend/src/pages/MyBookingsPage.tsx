import { seatSummary } from '../lib/ground';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api/endpoints';
import { Dialog } from '../components/Dialog';
import { EmptyState, ErrorState, Loading, Notice } from '../components/states';
import { EventImage } from '../features/events/EventImage';
import { formatDate, formatMoney } from '../lib/format';
import type { Booking } from '../lib/types';

export function MyBookingsPage() {
  const queryClient = useQueryClient();
  const bookings = useQuery({ queryKey: ['bookings'], queryFn: api.myBookings });
  const [pending, setPending] = useState<Booking | null>(null);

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
        <ul className="space-y-4">
          {bookings.data.map((booking) => (
            <li key={booking.id} className="panel flex flex-col overflow-hidden sm:flex-row">
              <EventImage
                cover={booking.event.cover}
                seed={booking.event.eventCode}
                name={booking.event.name}
                category={booking.event.category}
                className="mx-auto h-fit w-28 shrink-0 rounded-lg max-sm:mt-4 sm:m-4 sm:w-28"
              />
              <div className="flex-1 p-5">
                <h2 className="text-lg font-bold">{booking.event.name}</h2>
                <p className="text-muted text-sm">
                  {booking.event.venue} · {formatDate(booking.event.eventDate)}
                </p>
                <p className="mt-2 text-sm">
                  {booking.tickets} ticket{booking.tickets > 1 ? 's' : ''} ·{' '}
                  {booking.seats?.length ? `${seatSummary(booking)} · ` : ''}
                  <strong>{formatMoney(booking.totalPrice)}</strong>
                </p>
                <p className="text-muted text-xs">Booked {formatDate(booking.bookedAt)}</p>
              </div>
              <div className="flex items-center justify-between gap-3 px-5 pb-5 sm:flex-col sm:items-end sm:justify-center sm:py-5">
                <span
                  className={`text-sm font-bold uppercase ${booking.status === 'confirmed' ? 'text-moss' : 'text-muted'}`}
                >
                  {booking.status}
                  {booking.refunded && ' · refunded'}
                </span>
                {booking.cancellable && (
                  <button
                    type="button"
                    className="btn-danger"
                    aria-label={`Cancel booking for ${booking.event.name}`}
                    onClick={() => setPending(booking)}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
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

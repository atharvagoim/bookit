import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../api/endpoints';
import { Pagination } from '../../components/Pagination';
import { EmptyState, ErrorState, Loading } from '../../components/states';
import { formatDate, formatMoney } from '../../lib/format';

export function BookingsOverviewPage() {
  const [page, setPage] = useState(1);
  const bookings = useQuery({
    queryKey: ['bookings', 'admin', page],
    queryFn: () => api.adminBookings(page),
  });

  return (
    <section>
      {bookings.isPending ? (
        <Loading label="Loading bookings" />
      ) : bookings.isError ? (
        <ErrorState error={bookings.error} onRetry={() => void bookings.refetch()} />
      ) : bookings.data.data.length === 0 ? (
        <EmptyState title="No bookings yet" />
      ) : (
        <>
          <div className="panel overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="text-muted border-line border-b">
                <tr>
                  {['Customer', 'Event', 'Tickets', 'Total', 'Booked', 'Status'].map((heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className={`px-4 py-3 text-xs font-medium ${heading === 'Tickets' || heading === 'Total' ? 'text-right' : ''}`}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-line divide-y">
                {bookings.data.data.map((booking) => (
                  <tr key={booking.id}>
                    <td className="px-4 py-3">
                      <span className="block font-semibold">{booking.customer?.name}</span>
                      <span className="text-muted text-xs">{booking.customer?.email}</span>
                    </td>
                    <td className="px-4 py-3">{booking.event.name}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{booking.tickets}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">
                      {formatMoney(booking.totalPrice)}
                    </td>
                    <td className="px-4 py-3">{formatDate(booking.bookedAt)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${
                          booking.status === 'confirmed'
                            ? 'bg-moss/10 text-moss'
                            : 'bg-ink/5 text-muted'
                        }`}
                      >
                        {booking.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={bookings.data.meta} onChange={setPage} />
        </>
      )}
    </section>
  );
}

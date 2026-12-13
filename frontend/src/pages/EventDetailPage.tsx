import { Icon, categoryIcon } from '../components/Icon';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { api } from '../api/endpoints';
import { BookingHeader } from '../features/bookings/BookingHeader';
import { ErrorState, Loading } from '../components/states';
import { BookingForm } from '../features/bookings/BookingForm';
import { SeatBooking } from '../features/bookings/SeatBooking';
import { StandBooking } from '../features/bookings/StandBooking';
import { groundOf } from '../lib/ground';
import { Availability } from '../features/events/Availability';
import { categoryLabel, formatDate, formatMoney } from '../lib/format';

export function EventDetailPage() {
  const { id = '' } = useParams();
  const event = useQuery({ queryKey: ['event', id], queryFn: () => api.event(id) });

  if (event.isPending) return <Loading label="Loading event" />;
  if (event.isError) {
    return <ErrorState error={event.error} onRetry={() => void event.refetch()} />;
  }
  const data = event.data;
  // Films are booked by seat, so they get the hall instead of a ticket count.
  if (data.category === 'theatre') {
    return (
      <article className="mx-auto max-w-5xl">
        <BookingHeader title="Select your seats" />
        <SeatBooking key={data.id} event={data} />
      </article>
    );
  }

  if (groundOf(data)) {
    return (
      <article className="mx-auto max-w-5xl">
        <BookingHeader title="Choose your stand" />
        <StandBooking key={data.id} event={data} />
      </article>
    );
  }

  return (
    <article className="mx-auto max-w-5xl">
      <BookingHeader title="Book tickets" />
      <div className="mt-5 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <div>
          <p className="text-muted text-xs font-bold tracking-widest uppercase">
            <Icon name={categoryIcon(data.category)} className="mr-1.5" />
            {categoryLabel(data.category)} · {data.eventCode}
          </p>
          <h1 className="mt-2 text-4xl font-extrabold md:text-5xl">{data.name}</h1>
          <dl className="mt-6 grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-muted text-sm">
                <Icon name="calendar" className="mr-1.5" />
                When
              </dt>
              <dd className="font-semibold">{formatDate(data.eventDate)}</dd>
            </div>
            <div>
              <dt className="text-muted text-sm">
                <Icon name="pin" className="mr-1.5" />
                Where
              </dt>
              <dd className="font-semibold">{data.venue}</dd>
            </div>
          </dl>
          <p className="mt-6 max-w-prose leading-relaxed whitespace-pre-line">{data.description}</p>
        </div>
        <aside className="panel h-fit p-6">
          <div className="mb-5 flex items-baseline justify-between gap-3">
            <p className="font-display text-2xl font-bold">{formatMoney(data.ticketPrice)}</p>
            <Availability event={data} />
          </div>
          <BookingForm key={data.id} event={data} />
        </aside>
      </div>
    </article>
  );
}

import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { api } from '../api/endpoints';
import { ErrorState, Loading } from '../components/states';
import { BookingForm } from '../features/bookings/BookingForm';
import { Availability } from '../features/events/Availability';
import { EventImage } from '../features/events/EventImage';
import { categoryLabel, formatDate, formatMoney } from '../lib/format';

export function EventDetailPage() {
  const { id = '' } = useParams();
  const event = useQuery({ queryKey: ['event', id], queryFn: () => api.event(id) });

  if (event.isPending) return <Loading label="Loading event" />;
  if (event.isError) {
    return <ErrorState error={event.error} onRetry={() => void event.refetch()} />;
  }
  const data = event.data;

  return (
    <article>
      <Link to="/events" className="text-muted hover:text-ink text-sm font-semibold">
        ← All events
      </Link>
      <EventImage
        seed={data.eventCode}
        name={data.name}
        category={data.category}
        className="mt-4 h-52 w-full rounded-3xl md:h-72"
      />
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <div>
          <p className="text-muted text-xs font-bold tracking-widest uppercase">
            {categoryLabel(data.category)} · {data.eventCode}
          </p>
          <h1 className="mt-2 text-4xl font-extrabold md:text-5xl">{data.name}</h1>
          <dl className="mt-6 grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-muted text-sm">When</dt>
              <dd className="font-semibold">{formatDate(data.eventDate)}</dd>
            </div>
            <div>
              <dt className="text-muted text-sm">Where</dt>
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

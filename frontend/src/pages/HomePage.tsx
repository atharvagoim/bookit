import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api/endpoints';
import { Dialog } from '../components/Dialog';
import { EmptyState, ErrorState, Loading } from '../components/states';
import { useSession } from '../features/auth/useSession';
import { BookingForm } from '../features/bookings/BookingForm';
import { EventGrid } from '../features/events/EventGrid';
import { Banner } from '../features/home/Banner';
import { categoryLabel } from '../lib/format';
import { PHOTOS } from '../lib/photos';
import { CATEGORIES, type EventDetails } from '../lib/types';

const FEATURED = 3;

function Welcome() {
  const collage = (['concert', 'festival', 'sports', 'theatre'] as const).map((category) =>
    PHOTOS.find((photo) => photo.category === category)!,
  );
  return (
    <section className="dark-surface bg-ink relative isolate overflow-hidden rounded-3xl text-white">
      <div aria-hidden="true" className="absolute inset-0 -z-20 grid grid-cols-2 md:grid-cols-4">
        {collage.map((photo) => (
          <img key={photo.src} src={photo.src} alt="" className="size-full min-h-0 object-cover" />
        ))}
      </div>
      <div
        aria-hidden="true"
        className="from-ink via-ink/70 to-ink/30 absolute inset-0 -z-10 bg-gradient-to-t"
      />
      <div className="flex min-h-[36rem] flex-col justify-end p-6 sm:p-10">
        <h1 className="max-w-3xl text-6xl sm:text-8xl">Nights worth leaving home for.</h1>
        <p className="mt-4 max-w-xl text-lg text-white/85">
          Concerts, festivals, movies, comedy and match days across India. Sign in to see what’s on
          and reserve your seats.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/register" className="btn-light">
            Create an account
          </Link>
          <Link to="/login" className="btn-secondary border-white/40 text-white hover:border-white">
            Sign in
          </Link>
        </div>
      </div>
    </section>
  );
}

function Discover() {
  const upcoming = useQuery({
    queryKey: ['events', 'home'],
    queryFn: () => api.upcomingEvents(15),
  });
  const [booking, setBooking] = useState<EventDetails | null>(null);

  if (upcoming.isPending) return <Loading label="Finding events" />;
  if (upcoming.isError) {
    return <ErrorState error={upcoming.error} onRetry={() => void upcoming.refetch()} />;
  }
  const all = upcoming.data.data;
  if (all.length === 0) {
    return (
      <EmptyState title="Nothing on the calendar yet">
        <p>New events will show up here.</p>
      </EmptyState>
    );
  }
  // The first is featured in the banner and leads it; the grids start after it.
  const [, ...rest] = all;
  const soon = rest.slice(0, 8);
  const more = rest.slice(8, 12);

  return (
    <>
      <h1 className="sr-only">What’s happening across India?</h1>
      <Banner events={all.slice(0, FEATURED)} onBook={setBooking} />

      <nav aria-label="Categories" className="my-8 flex gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((category) => (
          <Link key={category} to={`/events?category=${category}`} className="btn-secondary">
            {categoryLabel(category)}
          </Link>
        ))}
      </nav>

      <section aria-labelledby="coming-soon">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 id="coming-soon" className="text-5xl">
            Coming soon
          </h2>
          <Link to="/events" className="font-semibold underline-offset-4 hover:underline">
            Browse all events
          </Link>
        </div>
        <EventGrid events={soon} />
      </section>

      {more.length > 0 && (
        <section aria-labelledby="more-to-explore" className="mt-12">
          <h2 id="more-to-explore" className="mb-6 text-5xl">
            More to explore
          </h2>
          <EventGrid events={more} />
        </section>
      )}

      {booking && (
        <Dialog title={booking.name} onClose={() => setBooking(null)}>
          <BookingForm key={booking.id} event={booking} />
        </Dialog>
      )}
    </>
  );
}

export function HomePage() {
  return useSession() ? <Discover /> : <Welcome />;
}

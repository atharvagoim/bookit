import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api/endpoints';
import { Dialog } from '../components/Dialog';
import { EmptyState, ErrorState, Loading } from '../components/states';
import { useSession } from '../features/auth/useSession';
import { BookingForm } from '../features/bookings/BookingForm';
import { Availability } from '../features/events/Availability';
import { EventArt } from '../features/events/EventArt';
import { EventRow } from '../features/events/EventRow';
import { EventsPanel } from '../features/events/EventsPanel';
import { capitalise, cityOf, formatDate, formatMoney, hasStarted } from '../lib/format';
import { CATEGORIES } from '../lib/types';

/** Dark poster banner: art behind a gradient, with the headline and search on top. */
function Hero({
  art,
  children,
  aside,
  tall = false,
}: {
  art: React.ReactNode;
  children: React.ReactNode;
  aside?: React.ReactNode;
  tall?: boolean;
}) {
  return (
    <section className="dark-surface bg-ink relative isolate overflow-hidden rounded-3xl text-white">
      <div aria-hidden="true" className="absolute inset-0 -z-20">
        {art}
      </div>
      <div
        aria-hidden="true"
        className="from-ink/95 via-ink/50 to-ink/0 absolute inset-0 -z-10 bg-gradient-to-t"
      />
      <div
        className={`flex flex-col justify-end gap-8 p-6 sm:p-10 lg:grid lg:grid-cols-[1fr_21rem] lg:items-end ${tall ? 'min-h-[36rem]' : 'min-h-[28rem]'}`}
      >
        <div>{children}</div>
        {aside}
      </div>
    </section>
  );
}

function Welcome() {
  return (
    <Hero
      tall
      art={
        <div className="grid size-full grid-cols-2 md:grid-cols-4">
          {(['concert', 'festival', 'sports', 'theatre'] as const).map((category) => (
            <EventArt
              key={category}
              seed={`welcome-${category}`}
              category={category}
              className="size-full"
            />
          ))}
        </div>
      }
    >
      <h1 className="text-6xl sm:text-8xl">Nights worth leaving home for.</h1>
      <p className="mt-4 max-w-xl text-lg text-white/80">
        Concerts, festivals, theatre, comedy and match days across India. Sign in to see what’s on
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
    </Hero>
  );
}

function Discover() {
  const upcoming = useQuery({
    queryKey: ['events', 'home'],
    queryFn: () => api.upcomingEvents(13),
  });
  const [booking, setBooking] = useState(false);

  if (upcoming.isPending) return <Loading label="Finding events" />;
  if (upcoming.isError) {
    return <ErrorState error={upcoming.error} onRetry={() => void upcoming.refetch()} />;
  }
  const [next, ...rest] = upcoming.data.data;
  if (!next) {
    return (
      <EmptyState title="Nothing on the calendar yet">
        <p>New events will show up here.</p>
      </EmptyState>
    );
  }
  const list = rest.slice(0, 6);
  const more = rest.slice(6, 12);

  return (
    <>
      <Hero
        art={
          <EventArt
            seed={next.eventCode}
            category={next.category}
            className="size-full object-cover"
          />
        }
        aside={
          <div className="rounded-2xl bg-white/10 p-5 backdrop-blur-md">
            <p className="text-xs font-bold tracking-widest uppercase opacity-80">Next up</p>
            <p className="poster mt-2 text-3xl">{next.name}</p>
            <p className="mt-2 text-sm text-white/80">
              {next.venue}
              <br />
              {formatDate(next.eventDate)} · {capitalise(next.category)} · {cityOf(next.venue)}
            </p>
            <p className="mt-3 flex items-center gap-3">
              <span className="font-display text-xl font-bold">
                {formatMoney(next.ticketPrice)}
              </span>
              <span className="rounded-full bg-white px-3 py-0.5">
                <Availability event={next} />
              </span>
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                className="btn-light"
                disabled={next.availableSeats === 0 || hasStarted(next.eventDate)}
                aria-label={`Book ${next.name}`}
                onClick={() => setBooking(true)}
              >
                Book
              </button>
              <Link
                to={`/events/${next.id}`}
                className="btn-secondary border-white/40 text-white hover:border-white"
              >
                See details
              </Link>
            </div>
          </div>
        }
      >
        <h1 className="text-6xl sm:text-8xl">What’s happening across India?</h1>
      </Hero>

      <nav aria-label="Categories" className="my-8 flex gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((category) => (
          <Link key={category} to={`/events?category=${category}`} className="btn-secondary">
            {capitalise(category)}
          </Link>
        ))}
      </nav>

      <div className="grid gap-10 lg:grid-cols-[1fr_26rem]">
        <section aria-labelledby="coming-soon" className="min-w-0">
          <div className="mb-6 flex items-end justify-between gap-4">
            <h2 id="coming-soon" className="text-5xl">
              Coming soon
            </h2>
            <Link to="/events" className="font-semibold underline-offset-4 hover:underline">
              Browse all events
            </Link>
          </div>
          <ul className="grid gap-x-10 gap-y-8 2xl:grid-cols-2">
            {list.map((event) => (
              <li key={event.id}>
                <EventRow event={event} />
              </li>
            ))}
          </ul>
        </section>
        <EventsPanel title="More to explore" events={more} />
      </div>

      {booking && (
        <Dialog title={next.name} onClose={() => setBooking(false)}>
          <BookingForm key={next.id} event={next} />
        </Dialog>
      )}
    </>
  );
}

export function HomePage() {
  return useSession() ? <Discover /> : <Welcome />;
}

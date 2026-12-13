import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api } from '../api/endpoints';
import { EmptyState, ErrorState, Loading } from '../components/states';
import { useSession } from '../features/auth/useSession';
import { EventRow } from '../features/events/EventRow';
import { MyRecommendations } from '../features/events/MyRecommendations';
import { EventGrid } from '../features/events/EventGrid';
import { FeaturedBanner } from '../features/events/FeaturedBanner';
import { PHOTOS } from '../lib/photos';

function Welcome() {
  const collage = (['concert', 'festival', 'sports', 'theatre'] as const).map((category) =>
    PHOTOS.find((photo) => photo.category === category)!,
  );
  return (
    <section className="dark-surface bg-night relative isolate overflow-hidden rounded-3xl text-white">
      <div aria-hidden="true" className="absolute inset-0 -z-20 grid grid-cols-2 md:grid-cols-4">
        {collage.map((photo) => (
          <img key={photo.src} src={photo.src} alt="" className="size-full min-h-0 object-cover" />
        ))}
      </div>
      <div
        aria-hidden="true"
        className="from-ink via-ink/70 to-ink/30 absolute inset-0 -z-10 bg-gradient-to-t"
      />
      <div className="flex min-h-[28rem] flex-col justify-end p-6 sm:p-10">
        <h1 className="max-w-3xl text-6xl sm:text-8xl">Nights worth leaving home for.</h1>
        <p className="mt-4 max-w-xl text-lg text-white/85">
          Concerts, festivals, movies, comedy and match days across India. Look round freely; you
          only need an account to book.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/events" className="btn-light">
            Browse events
          </Link>
          <Link
            to="/register"
            className="btn-secondary border-white/40 text-white hover:border-white"
          >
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

/** `guest` leaves out what needs an account, and sits under the welcome. */
function Discover({ guest }: { guest?: boolean }) {
  const Title = guest ? 'h2' : 'h1';
  const upcoming = useQuery({
    queryKey: ['events', 'home'],
    queryFn: () => api.upcomingEvents(12),
  });

  if (upcoming.isPending) return <Loading label="Finding events" />;
  if (upcoming.isError && guest) return null;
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
  const soon = all.slice(0, 8);
  const more = all.slice(8, 12);

  return (
    <>
      {!guest && <FeaturedBanner events={all} />}

      <section aria-labelledby="happening">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <Title
            id="happening"
            className="text-[clamp(1.05rem,4.6vw,1.5rem)] whitespace-nowrap sm:text-3xl"
          >
            What’s happening across India?
          </Title>
          <Link
            to="/events"
            className="text-brand font-semibold underline-offset-4 hover:underline"
          >
            Browse all events
          </Link>
        </div>
        <EventGrid events={soon} />
      </section>

      {!guest && <MyRecommendations />}

      {more.length > 0 && (
        <section aria-labelledby="more-to-explore" className="mt-12">
          <h2 id="more-to-explore" className="mb-6 text-2xl whitespace-nowrap sm:text-3xl">
            More to explore
          </h2>
          <EventRow events={more} />
        </section>
      )}
    </>
  );
}

export function HomePage() {
  if (useSession()) return <Discover />;
  return (
    <div className="space-y-10">
      <Welcome />
      <div>
        <Discover guest />
      </div>
    </div>
  );
}

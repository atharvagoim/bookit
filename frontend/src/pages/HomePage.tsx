import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api } from '../api/endpoints';
import { EmptyState, ErrorState, Loading } from '../components/states';
import { EventRow } from '../features/events/EventRow';
import { MyRecommendations } from '../features/events/MyRecommendations';
import { EventGrid } from '../features/events/EventGrid';
import { FeaturedBanner } from '../features/events/FeaturedBanner';

/** The same for everyone, signed in or not. */
export function HomePage() {
  const upcoming = useQuery({
    queryKey: ['events', 'home'],
    queryFn: () => api.upcomingEvents(12),
  });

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
  const soon = all.slice(0, 8);
  const more = all.slice(8, 12);

  return (
    <>
      <FeaturedBanner events={all} />

      <section aria-labelledby="happening">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h1
            id="happening"
            className="text-[clamp(1.05rem,4.6vw,1.5rem)] whitespace-nowrap sm:text-3xl"
          >
            What’s happening across India?
          </h1>
          <Link
            to="/events"
            className="text-brand font-semibold underline-offset-4 hover:underline"
          >
            Browse all events
          </Link>
        </div>
        <EventGrid events={soon} />
      </section>

      <MyRecommendations />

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

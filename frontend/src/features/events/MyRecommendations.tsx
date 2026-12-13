import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/endpoints';
import { useSession } from '../auth/useSession';
import { EventRow } from './EventRow';

/** Events picked from what you have booked before, or a few at random until you have. */
export function MyRecommendations() {
  const userId = useSession()?.user.id;
  const mine = useQuery({
    // Signing in swaps a guest's random few for your own.
    queryKey: ['events', 'mine', userId],
    queryFn: api.myRecommendations,
    retry: false,
    // A random pick should not reshuffle every time the page is looked at again.
    staleTime: 5 * 60_000,
  });
  if (!mine.data?.events.length) return null;

  return (
    <section aria-labelledby="my-recommendations" className="mt-12">
      <h2 id="my-recommendations" className="mb-5 text-2xl whitespace-nowrap sm:text-3xl">
        Our recommendations
      </h2>
      <EventRow events={mine.data.events} />
    </section>
  );
}

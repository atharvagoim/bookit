import { Icon } from '../../components/Icon';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/endpoints';
import { EventRow } from './EventRow';

/** Events picked from what you have booked before, or a few at random until you have. */
export function MyRecommendations() {
  const mine = useQuery({
    queryKey: ['events', 'mine'],
    queryFn: api.myRecommendations,
    retry: false,
    // A random pick should not reshuffle every time the page is looked at again.
    staleTime: 5 * 60_000,
  });
  if (!mine.data?.events.length) return null;

  return (
    <section aria-labelledby="my-recommendations" className="mt-12">
      <h2 id="my-recommendations" className="text-2xl whitespace-nowrap sm:text-3xl">
        <Icon name="sparkle" className="mr-2" />
        My recommendations
      </h2>
      <p className="text-muted mt-1 mb-5 text-sm">
        {mine.data.basis === 'history'
          ? 'Based on what you’ve booked'
          : 'A random pick until you book something'}
      </p>
      <EventRow events={mine.data.events} />
    </section>
  );
}

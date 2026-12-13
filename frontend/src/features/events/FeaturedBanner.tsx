import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/endpoints';
import type { EventDetails } from '../../lib/types';
import { useCity } from '../header/useCity';
import { BannerCarousel } from './BannerCarousel';
import { BannerSlide } from './BannerSlide';

/** The soonest event that can still be booked, one in the visitor's city if there is one. */
function featured(events: EventDetails[], city: string) {
  const open = events.filter((e) => e.availableSeats > 0);
  return (city && open.find((e) => e.venue.includes(city))) || open[0];
}

/** The banners an admin has chosen; until there are any, one for an event coming soon. */
export function FeaturedBanner({ events }: { events: EventDetails[] }) {
  const city = useCity();
  const chosen = useQuery({ queryKey: ['banners'], queryFn: api.banners, retry: false });
  // Waiting a moment is better than showing one banner and then swapping it.
  if (chosen.isPending) return null;
  if (chosen.data?.length) return <BannerCarousel banners={chosen.data} />;

  const event = featured(events, city);
  if (!event) return null;
  return (
    <section aria-label="Featured event" className="mb-6">
      <BannerSlide event={event} />
    </section>
  );
}

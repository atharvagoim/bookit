import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/endpoints';
import type { EventDetails } from '../../lib/types';
import { useCity } from '../header/useCity';
import { BannerCarousel } from './BannerCarousel';

const SHOWN = 5;

/** Events that can still be booked, soonest first, those in the visitor's city ahead. */
function coming(events: EventDetails[], city: string) {
  const open = events.filter((e) => e.availableSeats > 0);
  const near = city ? open.filter((e) => e.venue.includes(city)) : [];
  return [...near, ...open.filter((e) => !near.includes(e))].slice(0, SHOWN);
}

/** The banners an admin has chosen; until there are any, a few events coming soon. */
export function FeaturedBanner({ events }: { events: EventDetails[] }) {
  const city = useCity();
  const chosen = useQuery({ queryKey: ['banners'], queryFn: api.banners, retry: false });
  // Waiting a moment is better than showing one banner and then swapping it.
  if (chosen.isPending) return null;
  const banners = chosen.data?.length
    ? chosen.data
    : coming(events, city).map((event) => ({ id: event.id, image: null, event }));
  return banners.length ? <BannerCarousel banners={banners} /> : null;
}

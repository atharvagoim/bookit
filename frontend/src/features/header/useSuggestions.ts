import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '../../api/endpoints';
import { categoryLabel } from '../../lib/format';
import type { Booking, Category, EventDetails } from '../../lib/types';

/** Long enough to skip the letters in between, short enough to feel live. */
const PAUSE_MS = 250;
const SHOWN = 5;

function useDebounced(value: string) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

/** The kind of event the visitor has booked most. */
function favourite(bookings: Booking[]): Category | undefined {
  const counts = new Map<Category, number>();
  for (const { event } of bookings) {
    counts.set(event.category, (counts.get(event.category) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

const open = (events: EventDetails[], booked: Set<string>) =>
  events.filter((e) => e.availableSeats > 0 && !booked.has(e.id)).slice(0, SHOWN);

/**
 * What to list under the search box: events matching the text, or, before anything is typed,
 * a few worth a look.
 */
export function useSuggestions(text: string, city: string, active: boolean) {
  const typed = text.trim();
  const term = useDebounced(typed);
  const searching = typed.length >= 2;
  const inCity: Record<string, string> = city ? { venue: city } : {};
  const search = (params: Record<string, string>, enabled: boolean) => ({
    queryKey: ['events', 'suggest', params],
    queryFn: () => api.searchEvents(params),
    enabled,
  });

  const matches = useQuery(
    search({ ...inCity, name: term, limit: '6' }, active && searching && term === typed),
  );
  const bookings = useQuery({
    queryKey: ['bookings'],
    queryFn: api.myBookings,
    enabled: active && !searching,
    retry: false,
  });
  const liked = favourite(bookings.data ?? []);
  const idle = active && !searching && !bookings.isPending;
  const similar = useQuery(
    search({ ...inCity, category: liked ?? '', limit: '20' }, idle && Boolean(liked)),
  );
  const soon = useQuery(search({ ...inCity, limit: '20' }, idle));

  const booked = new Set((bookings.data ?? []).map((b) => b.eventId));
  const picks = open(similar.data?.data ?? [], booked);
  const becauseYouBook = liked && picks.length > 0;

  return {
    searching,
    loading: searching
      ? term !== typed || matches.isPending
      : bookings.isPending || soon.isPending || (Boolean(liked) && similar.isPending),
    title: becauseYouBook ? `Because you book ${categoryLabel(liked)}` : 'Coming up',
    events: searching
      ? (matches.data?.data ?? [])
      : becauseYouBook
        ? picks
        : open(soon.data?.data ?? [], booked),
  };
}

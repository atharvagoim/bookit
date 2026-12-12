import { useSyncExternalStore } from 'react';
import { cityStore } from '../../api/city-store';

export const useCity = () => useSyncExternalStore(cityStore.subscribe, cityStore.get);

/** `/events` with the given filters; the remembered city is added as a venue filter. */
export function eventsUrl(city: string, filters: Record<string, string | undefined> = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  if (city) params.set('venue', city);
  const query = params.toString();
  return query ? `/events?${query}` : '/events';
}

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '../../api/endpoints';

/** Long enough to skip the letters in between, short enough to feel live. */
const PAUSE_MS = 250;

function useDebounced(value: string) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

/**
 * Events matching what is typed, or nothing while there is nothing to show. The answer carries
 * the text it was for; the last one stays up while the next is fetched.
 */
export function useSuggestions(text: string, city: string, active: boolean) {
  const typed = text.trim();
  const term = useDebounced(typed);
  const { data } = useQuery({
    queryKey: ['events', 'suggest', term, city],
    queryFn: async () => {
      const inCity: Record<string, string> = city ? { venue: city } : {};
      const found = await api.searchEvents({ ...inCity, name: term, limit: '6' });
      return { term, events: found.data };
    },
    enabled: active && term.length >= 2 && term === typed,
    placeholderData: keepPreviousData,
  });

  return active && typed.length >= 2 ? data : undefined;
}

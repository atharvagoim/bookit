import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '../../api/endpoints';
import { formatShortDate } from '../../lib/format';

/** Type a name or code, then choose from what matches. */
export function EventPicker({ onPick }: { onPick: (eventId: string) => void }) {
  const [text, setText] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setTerm(text.trim()), 250);
    return () => clearTimeout(timer);
  }, [text]);
  const matches = useQuery({
    queryKey: ['events', 'pick', term],
    queryFn: () => api.adminEvents(1, term),
    enabled: term.length >= 2 && term === text.trim(),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="space-y-2">
      <input
        type="search"
        aria-label="Find an event"
        placeholder="Find an event by name or code"
        className="input max-w-md"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {text.trim().length >= 2 && (
        <ul className="max-h-56 max-w-md space-y-1 overflow-y-auto">
          {matches.data?.data.map((event) => (
            <li key={event.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(event.id);
                  setText('');
                }}
                className="border-line hover:border-brand w-full cursor-pointer rounded-xl border px-3 py-2 text-left text-sm"
              >
                <span className="font-semibold">{event.name}</span>{' '}
                <span className="text-muted">
                  {formatShortDate(event.eventDate)} · {event.venue}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

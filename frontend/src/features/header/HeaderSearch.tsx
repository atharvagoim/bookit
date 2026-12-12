import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { eventsUrl, useCity } from './useCity';

/** A search box for event names. Press Enter to search; the chosen city is applied too. */
export function HeaderSearch({ className = '' }: { className?: string }) {
  const navigate = useNavigate();
  const city = useCity();
  const [text, setText] = useState('');

  function submit(e: FormEvent) {
    e.preventDefault();
    void navigate(eventsUrl(city, { name: text.trim() }));
  }

  return (
    <form role="search" aria-label="Site search" onSubmit={submit} className={className}>
      <div className="bg-line/60 focus-within:ring-ink flex items-center gap-2 rounded-full px-4 focus-within:ring-2">
        <svg viewBox="0 0 20 20" className="text-muted size-4 shrink-0" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="m13 13 4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          aria-label="Search events"
          placeholder="Search events"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="min-h-10 w-full bg-transparent text-sm outline-none placeholder:text-black/45"
        />
      </div>
    </form>
  );
}

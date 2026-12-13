import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { formatPrice, formatShortDate } from '../../lib/format';
import { useSession } from '../auth/useSession';
import { EventImage } from '../events/EventImage';
import { eventsUrl, useCity } from './useCity';
import { useSuggestions } from './useSuggestions';
import { useTypedPlaceholder } from './useTypedPlaceholder';

/**
 * A search box for event names that lists matches as you type. Press Enter for the full results;
 * the chosen city is applied throughout.
 */
export function HeaderSearch({ className = '' }: { className?: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const city = useCity();
  const signedIn = Boolean(useSession());
  const [text, setText] = useState('');
  // Remembers which page the list was opened on, so going anywhere else puts it away.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useTypedPlaceholder(input, location.pathname === '/');
  const open = openOn === location.key && signedIn;
  const setOpen = (next: boolean) => setOpenOn(next ? location.key : null);
  const found = useSuggestions(text, city, open);
  const term = text.trim();

  function submit(e: FormEvent) {
    e.preventDefault();
    setOpen(false);
    void navigate(eventsUrl(city, { name: term }));
  }

  /** Escape closes; the arrows move between the box and the suggestions. */
  function keys(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      // Focus first: focusing the box would otherwise reopen the list.
      input.current?.focus();
      setOpen(false);
      return;
    }
    if (!found || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    e.preventDefault();
    const links = [...form.current!.querySelectorAll('a')];
    const at = links.indexOf(document.activeElement as HTMLAnchorElement);
    const next = at + (e.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) input.current?.focus();
    else links[Math.min(next, links.length - 1)]?.focus();
  }

  return (
    <form
      ref={form}
      role="search"
      aria-label="Site search"
      onSubmit={submit}
      onKeyDown={keys}
      // Leaving the search altogether, by click or by Tab, puts the list away.
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      className={`relative ${className}`}
    >
      <div className="bg-line/60 focus-within:ring-brand flex items-center gap-2 rounded-full px-4 focus-within:ring-2">
        <svg viewBox="0 0 20 20" className="text-muted size-4 shrink-0" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="m13 13 4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <input
          ref={input}
          type="search"
          // The pill around it shows that it is selected.
          data-bare
          aria-label="Search events"
          placeholder="Search events by name"
          autoComplete="off"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          className="min-h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted"
        />
      </div>

      {found && (
        <section
          aria-label="Search suggestions"
          // Keeps the box focused while a suggestion is pressed, so it is not closed first.
          onMouseDown={(e) => e.preventDefault()}
          className="border-line text-ink absolute inset-x-0 top-full z-30 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border bg-card p-2 shadow-xl"
        >
          <ul>
            {found.events.map((event) => (
              <li key={event.id}>
                <Link
                  to={`/events/${event.id}`}
                  className="hover:bg-line/60 focus:bg-line/60 flex items-center gap-3 rounded-xl p-2"
                >
                  <EventImage
                    cover={event.cover}
                    seed={event.eventCode}
                    name={event.name}
                    category={event.category}
                    className="h-12 w-8 shrink-0 rounded-md"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{event.name}</span>
                    <span className="text-muted block truncate text-xs">
                      {formatShortDate(event.eventDate)} · {event.venue}
                    </span>
                  </span>
                  <span className="text-moss text-xs font-semibold whitespace-nowrap">
                    {Number(event.ticketPrice) === 0 ? 'Free' : formatPrice(event.ticketPrice)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {found.events.length === 0 ? (
            <p role="status" className="text-muted px-3 py-2 text-sm">
              No events match “{found.term}”
            </p>
          ) : (
            <Link
              to={eventsUrl(city, { name: found.term })}
              className="text-brand hover:bg-line/60 focus:bg-line/60 block rounded-xl px-3 py-2 text-sm font-semibold"
            >
              See all results for “{found.term}”
            </Link>
          )}
        </section>
      )}
    </form>
  );
}

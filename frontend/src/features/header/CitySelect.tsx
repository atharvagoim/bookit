import { useId } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { cityStore } from '../../api/city-store';
import { CITIES } from '../../lib/cities';
import { useCity } from './useCity';
import { menuItem, menuPanel, useDropdown } from './useDropdown';

/** Picks the city. Changing it filters the events by venue and is remembered for next time. */
export function CitySelect() {
  const city = useCity();
  const navigate = useNavigate();
  const location = useLocation();
  const listId = useId();
  const { open, close, boxProps, toggleProps } = useDropdown();
  const shown = city || 'All cities';

  function choose(next: string) {
    close();
    cityStore.set(next);
    // On the events page keep the other filters; elsewhere start a fresh list.
    const params = new URLSearchParams(location.pathname === '/events' ? location.search : '');
    if (next) params.set('venue', next);
    else params.delete('venue');
    params.delete('page');
    const query = params.toString();
    void navigate(query ? `/events?${query}` : '/events');
  }

  return (
    <div {...boxProps} className="relative">
      <button
        {...toggleProps}
        type="button"
        aria-label={`City: ${shown}`}
        aria-expanded={open}
        aria-controls={listId}
        className="text-brand flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-1 text-sm font-semibold"
      >
        {shown}
        <svg viewBox="0 0 12 8" className="w-3" aria-hidden="true">
          <path
            d="m1 1.5 5 5 5-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </button>
      {open && (
        // The padding bridges the gap to the button, so the pointer can travel down to the list.
        <div id={listId} className="absolute top-full right-0 z-30 w-52 pt-2">
          <ul aria-label="Cities" className={`${menuPanel} max-h-[70vh] overflow-y-auto`}>
            {['', ...CITIES].map((name) => (
              <li key={name}>
                <button
                  type="button"
                  aria-current={name === city ? 'true' : undefined}
                  onClick={() => choose(name)}
                  className={`${menuItem} ${name === city ? 'bg-line/60' : ''}`}
                >
                  {name || 'All cities'}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

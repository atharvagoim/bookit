import { Icon } from '../../components/Icon';
import { useId } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { cityStore } from '../../api/city-store';
import { CITIES } from '../../lib/cities';
import { useCity } from './useCity';
import { useLocateCity } from './useLocateCity';
import { menuItem, menuPanel, useDropdown } from './useDropdown';

/** Picks the city. Changing it filters the events by venue and is remembered for next time. */
export function CitySelect() {
  const city = useCity();
  const navigate = useNavigate();
  const location = useLocation();
  const listId = useId();
  const { open, close, boxProps, toggleProps } = useDropdown();
  const shown = city || 'All cities';

  const locator = useLocateCity(choose);

  function choose(next: string) {
    close();
    locator.clear();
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
        <Icon name="pin" />
        {shown}
        <svg viewBox="0 0 12 8" className="w-2" aria-hidden="true">
          <path
            d="m1 1.5 5 5 5-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </button>
      {(open || locator.message) && (
        // The padding bridges the gap to the button, so the pointer can travel down to the list.
        <div id={listId} className="absolute top-full right-0 z-30 w-56 pt-2">
          <div className={menuPanel}>
            {/* Shown even once the menu has closed, as the browser's own prompt can close it. */}
            {locator.message && (
              <p role="status" className="text-muted px-3 py-2 text-sm">
                {locator.message}
              </p>
            )}
            {open && (
              <>
                <button
                  type="button"
                  onClick={locator.locate}
                  disabled={locator.finding}
                  className={`${menuItem} text-brand border-line mb-1 flex items-center gap-2 border-b`}
                >
                  <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
                    <path
                      d="M12 2v3m0 14v3M2 12h3m14 0h3M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                  {locator.finding ? 'Finding you…' : 'Use my location'}
                </button>
                <ul aria-label="Cities" className="max-h-[60vh] overflow-y-auto">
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
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

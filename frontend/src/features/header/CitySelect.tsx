import { useLocation, useNavigate } from 'react-router';
import { cityStore } from '../../api/city-store';
import { CITIES } from '../../lib/cities';
import { useCity } from './useCity';

/** Picks the city. Changing it filters the events by venue and is remembered for next time. */
export function CitySelect() {
  const city = useCity();
  const navigate = useNavigate();
  const location = useLocation();

  function choose(next: string) {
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
    <label className="text-brand relative flex items-center font-semibold">
      <span className="sr-only">City</span>
      <select
        aria-label="City"
        value={city}
        onChange={(e) => choose(e.target.value)}
        className="field-sizing-content min-h-10 cursor-pointer appearance-none rounded-lg bg-transparent py-1 pr-5 pl-1 text-sm font-semibold outline-none focus-visible:outline-2"
      >
        <option value="">All cities</option>
        {CITIES.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      <svg
        viewBox="0 0 12 8"
        className="pointer-events-none absolute right-1 w-3"
        aria-hidden="true"
      >
        <path
          d="m1 1.5 5 5 5-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </label>
  );
}

import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { cityStore } from '../../api/city-store';
import { nearestCity } from '../../lib/nearest-city';

/**
 * Sets the city from where the visitor is, on opening the app and on signing in. A city picked by
 * hand is never replaced, and a refusal or a failure is left unmentioned: they did not ask.
 */
export function useAutoCity(userId: string | undefined) {
  const location = useLocation();
  const navigate = useNavigate();
  // The position arrives later, by which time the visitor may be on another page.
  const latest = useRef(location);
  useEffect(() => {
    latest.current = location;
  }, [location]);

  useEffect(() => {
    if (!cityStore.mayDetect() || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const city = nearestCity(coords.latitude, coords.longitude);
        // Checked again: they may have chosen while the browser was asking.
        if (!city || !cityStore.mayDetect()) return;
        cityStore.detected(city);
        const { pathname, search } = latest.current;
        const params = new URLSearchParams(search);
        if (pathname === '/events' && !params.has('venue')) {
          params.set('venue', city);
          void navigate(`/events?${params}`, { replace: true });
        }
      },
      () => {},
      { timeout: 10_000, maximumAge: 10 * 60_000 },
    );
  }, [userId, navigate]);
}

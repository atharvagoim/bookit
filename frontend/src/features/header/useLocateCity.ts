import { useState } from 'react';
import { nearestCity } from '../../lib/nearest-city';

const NOT_FOUND = 'Could not find your location. Pick a city instead.';

/** Asks the browser where the visitor is, only when called, and reports the nearest city. */
export function useLocateCity(onFound: (city: string) => void) {
  const [finding, setFinding] = useState(false);
  const [message, setMessage] = useState('');

  function locate() {
    // Absent on old browsers and on pages served without https (other than localhost).
    if (!navigator.geolocation) {
      setMessage('This browser cannot share your location here. Pick a city instead.');
      return;
    }
    setMessage('');
    setFinding(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setFinding(false);
        const city = nearestCity(coords.latitude, coords.longitude);
        if (city) onFound(city);
        else setMessage('No events near you yet. Pick a city instead.');
      },
      ({ code }) => {
        setFinding(false);
        // 1 is "permission denied"; the others mean no position could be worked out.
        setMessage(
          code === 1 ? 'Location is blocked. Allow it in your browser, or pick a city.' : NOT_FOUND,
        );
      },
      { timeout: 10_000, maximumAge: 10 * 60_000 },
    );
  }

  return { locate, finding, message, clear: () => setMessage('') };
}

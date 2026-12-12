const KEY = 'bookit.city';
const listeners = new Set<() => void>();
/** Used when the browser blocks storage, so the choice still lasts for the visit. */
let fallback = '';

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return fallback;
  }
}

/** The city the visitor picked in the top bar. Empty means every city. */
export const cityStore = {
  get: read,
  set(city: string) {
    fallback = city;
    try {
      if (city) localStorage.setItem(KEY, city);
      else localStorage.removeItem(KEY);
    } catch {
      // Storage can be unavailable; the in-memory value still works.
    }
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

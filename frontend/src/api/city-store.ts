const KEY = 'bookit.city';
/** Who set it: "visitor" by hand, or "location" from the browser. */
const FROM = 'bookit.cityFrom';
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

function write(city: string, from: 'visitor' | 'location') {
  fallback = city;
  try {
    if (city) localStorage.setItem(KEY, city);
    else localStorage.removeItem(KEY);
    localStorage.setItem(FROM, from);
  } catch {
    // Storage can be unavailable; the in-memory value still works.
  }
  listeners.forEach((listener) => listener());
}

/** The city shown in the top bar. Empty means every city. */
export const cityStore = {
  get: read,
  /** A choice made by hand, "All cities" included. */
  set: (city: string) => write(city, 'visitor'),
  detected: (city: string) => write(city, 'location'),
  /** True unless the visitor has made a choice of their own. */
  mayDetect() {
    try {
      const from = localStorage.getItem(FROM);
      // A city stored before this was recorded was picked by hand.
      return from === 'location' || (!from && !localStorage.getItem(KEY));
    } catch {
      return false;
    }
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

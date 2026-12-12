import type { Session } from '../lib/types';

const KEY = 'bookit.session';
const listeners = new Set<() => void>();

const isLive = (session: Session) => session.expiresAt * 1000 > Date.now();

function restore(): Session | null {
  try {
    const stored = sessionStorage.getItem(KEY);
    const session = stored ? (JSON.parse(stored) as Session) : null;
    return session && isLive(session) ? session : null;
  } catch {
    return null;
  }
}

let current = restore();

/** Per-tab session: cleared when the tab closes, never written to localStorage. */
export const sessionStore = {
  get: () => current,
  set(session: Session | null) {
    current = session;
    try {
      if (session) sessionStorage.setItem(KEY, JSON.stringify(session));
      else sessionStorage.removeItem(KEY);
    } catch {
      // Storage can be unavailable; the in-memory session still works.
    }
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

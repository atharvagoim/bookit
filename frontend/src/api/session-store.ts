import type { Session } from '../lib/types';

const KEY = 'bookit.session';
/** Says a refresh cookie should exist. Holds no secret: the cookie is out of scripts' reach. */
const MARKER = 'bookit.signedIn';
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

/** The access token stays in this tab; other tabs get their own from the refresh cookie. */
export const sessionStore = {
  get: () => current,
  set(session: Session | null) {
    current = session;
    try {
      if (session) sessionStorage.setItem(KEY, JSON.stringify(session));
      else {
        sessionStorage.removeItem(KEY);
        localStorage.removeItem(MARKER);
      }
    } catch {
      // Storage can be unavailable; the in-memory session still works.
    }
    listeners.forEach((listener) => listener());
  },
  /** Call after signing in, so a later visit knows it can ask for the session back. */
  remember() {
    try {
      localStorage.setItem(MARKER, '1');
    } catch {
      // Without storage the session simply ends with the tab.
    }
  },
  remembered() {
    try {
      return localStorage.getItem(MARKER) === '1';
    } catch {
      return false;
    }
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

// Signing out in one tab signs out the others.
window.addEventListener('storage', (event) => {
  if (event.key === MARKER && event.newValue === null) sessionStore.set(null);
});

import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useSession } from '../auth/useSession';

const KEY = 'bookit.choice';

/** What a guest had chosen for this event before going to sign in. */
export function keptChoice<T>(eventId: string): T | undefined {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as {
      eventId: string;
      choice: T;
    } | null;
    return kept?.eventId === eventId ? kept.choice : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Anyone may choose; booking needs an account. `signInFirst` puts the choice aside and goes to
 * sign in, which leads back here. The seats themselves are not held meanwhile.
 */
export function useGuest(eventId: string) {
  const guest = !useSession();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Once picked up it has done its job, and should not come back on a later visit.
  useEffect(() => {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      // Without storage nothing was kept.
    }
  }, []);

  function signInFirst(choice: unknown) {
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ eventId, choice }));
    } catch {
      // They choose again after signing in.
    }
    void navigate('/login', { state: { from: pathname, booking: true } });
  }
  return { guest, signInFirst };
}

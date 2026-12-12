import { useEffect, useState, type ReactNode } from 'react';
import { renewSession } from '../../api/client';
import { sessionStore } from '../../api/session-store';
import { Loading } from '../../components/states';

/**
 * In a new tab there is no access token yet. Ask for one before any page decides the visitor is
 * signed out.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const [restoring, setRestoring] = useState(
    () => !sessionStore.get() && sessionStore.remembered(),
  );

  useEffect(() => {
    if (restoring) void renewSession().finally(() => setRestoring(false));
  }, [restoring]);

  return restoring ? <Loading label="Signing you in" /> : children;
}

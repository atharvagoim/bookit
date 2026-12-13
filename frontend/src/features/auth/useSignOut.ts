import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { api } from '../../api/endpoints';
import { sessionStore } from '../../api/session-store';

/** Leaves this device: back to the front page, with nothing of the account kept. */
export function useSignOut() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return async function signOut() {
    await navigate('/');
    // Signed out here even if the server cannot be told; its cookie then expires on its own.
    if (sessionStore.remembered()) void api.logout().catch(() => {});
    sessionStore.set(null);
    queryClient.clear();
  };
}

import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router';
import { api } from '../../api/endpoints';
import { sessionStore } from '../../api/session-store';
import { Loading } from '../../components/states';
import { useSession } from './useSession';

/** Convenience routing only; the API enforces authentication and roles itself. */
export function RequireUser() {
  const session = useSession();
  const location = useLocation();
  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

/**
 * The role saved at sign-in can be out of date (an account promoted afterwards), so a session
 * that does not say "admin" is checked with the server before anyone is turned away.
 */
export function RequireAdmin() {
  const session = useSession();
  const isAdmin = session?.user.role === 'admin';
  const check = useQuery({
    queryKey: ['me'],
    queryFn: api.me,
    enabled: Boolean(session) && !isAdmin,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });

  const promoted = check.data?.role === 'admin' ? check.data : undefined;
  useEffect(() => {
    const current = sessionStore.get();
    if (promoted && current && current.user.role !== 'admin') {
      sessionStore.set({ ...current, user: promoted });
    }
  }, [promoted]);

  if (!session) return null;
  if (isAdmin) return <Outlet />;
  if (check.isFetching || promoted) return <Loading label="Checking your access" />;
  return (
    <AdminAccessRequired
      email={check.data?.email ?? session.user.email}
      error={check.error}
      onCheckAgain={() => void check.refetch()}
    />
  );
}

function AdminAccessRequired({
  email,
  error,
  onCheckAgain,
}: {
  email: string;
  error: Error | null;
  onCheckAgain: () => void;
}) {
  return (
    <section role="region" aria-labelledby="admin-required" className="panel mx-auto max-w-xl p-8">
      <h1 id="admin-required" className="text-5xl">
        Admin access required
      </h1>
      {error ? (
        <p className="mt-4">
          We could not check your access just now.{' '}
          <span className="text-muted">{error.message}</span>
        </p>
      ) : (
        <p className="mt-4">
          You are signed in as <strong>{email}</strong>, which does not have the admin role.
        </p>
      )}
      <p className="text-muted mt-3 text-sm">
        Admin access is granted to an account by whoever runs this project. If you are the owner,
        run{' '}
        <code className="bg-line rounded px-1.5 py-0.5">
          npm run make-admin -w backend -- {email}
        </code>{' '}
        and press Check again. No need to sign out first.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className="btn-primary" onClick={onCheckAgain}>
          Check again
        </button>
        <Link to="/events" className="btn-secondary">
          Back to events
        </Link>
      </div>
    </section>
  );
}

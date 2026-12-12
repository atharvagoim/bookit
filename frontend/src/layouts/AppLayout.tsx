import { useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useNavigate } from 'react-router';
import { sessionStore } from '../api/session-store';
import { useSession } from '../features/auth/useSession';
import { AskAiButton } from '../features/support/AskAiButton';
import { AccountMenu } from '../features/header/AccountMenu';
import { CitySelect } from '../features/header/CitySelect';
import { HeaderSearch } from '../features/header/HeaderSearch';
import { Logo, LogoImage } from '../features/header/Logo';
import { TopNav } from '../features/header/TopNav';

export function AppLayout() {
  const session = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function signOut() {
    await navigate('/');
    sessionStore.set(null);
    queryClient.clear();
  }

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="bg-ink sr-only z-10 p-3 text-white focus:not-sr-only focus:absolute"
      >
        Skip to content
      </a>
      <header className="border-line border-b">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
          <div className="order-1">
            <Logo />
          </div>
          <TopNav className="order-3 w-full md:order-2 md:w-auto" />
          <HeaderSearch className="order-4 w-full md:order-3 md:max-w-md md:flex-1" />
          <div className="order-2 ml-auto flex items-center gap-4 md:order-4">
            <CitySelect />
            {session ? (
              <AccountMenu user={session.user} onSignOut={() => void signOut()} />
            ) : (
              <>
                <Link to="/login" className="text-sm font-semibold hover:underline">
                  Sign in
                </Link>
                <Link to="/register" className="btn-primary min-h-10">
                  Join us
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <Outlet />
      </main>
      <footer className="dark-surface bg-ink mt-10 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 pt-8 pb-24">
          <LogoImage alt="Bookit" className="h-14" />
          <p className="text-sm text-white/70">
            Event ticket booking · Concerts, festivals, movies, comedy and sport ·{' '}
            <Link to="/credits" className="underline">
              Photo credits
            </Link>
          </p>
        </div>
      </footer>
      <AskAiButton />
    </div>
  );
}

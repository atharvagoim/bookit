import { Suspense } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { Loading } from '../components/states';
import { useAutoCity } from '../features/header/useAutoCity';
import { useSignOut } from '../features/auth/useSignOut';
import { useSession } from '../features/auth/useSession';
import { AskAiButton } from '../features/support/AskAiButton';
import { Footer } from '../features/footer/Footer';
import { AccountMenu } from '../features/header/AccountMenu';
import { CitySelect } from '../features/header/CitySelect';
import { HeaderSearch } from '../features/header/HeaderSearch';
import { Logo } from '../features/header/Logo';
import { TopNav } from '../features/header/TopNav';

/** Managing: pages where the browsing tools are only in the way. */
const SLIM_HEADER = /^\/admin(\/.*)?$/;
/** Booking has its own header, with the way back and the steps. */
const BOOKING = /^\/events\/[^/]+$/;

export function AppLayout() {
  const { pathname } = useLocation();
  const signingIn = pathname === '/login' || pathname === '/register';
  const browsing = !SLIM_HEADER.test(pathname);
  const session = useSession();
  useAutoCity(session?.user.id);
  const signOut = useSignOut();

  // Admins get the portal's own layout; anyone else is told why they cannot, in this one.
  if (!browsing && session?.user.role === 'admin') return <Outlet />;

  // Signing in and up have the whole screen to themselves.
  if (signingIn) {
    return (
      <main id="main">
        <div key={pathname} className="page-enter">
          <Outlet />
        </div>
      </main>
    );
  }

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <a
        href="#main"
        className="bg-ink sr-only z-10 p-3 text-paper focus:not-sr-only focus:absolute"
      >
        Skip to content
      </a>
      {!BOOKING.test(pathname) && (
        <header>
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-3 sm:gap-x-6 px-4 py-3">
            <div className="order-1">
              <Logo />
            </div>
            {browsing && (
              <>
                <TopNav className="order-3 w-full justify-center md:order-2 md:w-auto md:justify-start" />
                <HeaderSearch className="order-4 w-full md:order-3 md:max-w-md md:flex-1" />
              </>
            )}
            <div className="order-2 ml-auto flex items-center gap-2 sm:gap-4 md:order-4">
              {browsing && <CitySelect />}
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
      )}
      {/* Booking starts with a band of its own, hard against the top. */}
      <main
        id="main"
        className={`mx-auto w-full max-w-7xl flex-1 px-4 pb-6 ${BOOKING.test(pathname) ? '' : 'pt-4'}`}
      >
        <div key={pathname} className="page-enter">
          <Suspense fallback={<Loading label="Loading" />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
      <Footer />
      <AskAiButton key={session?.user.id ?? 'guest'} />
    </div>
  );
}

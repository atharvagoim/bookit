import { Suspense } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Icon, type IconName } from '../components/Icon';
import { Loading } from '../components/states';
import { useSession } from '../features/auth/useSession';
import { useSignOut } from '../features/auth/useSignOut';
import { AccountMenu } from '../features/header/AccountMenu';
import { Logo } from '../features/header/Logo';

const SECTIONS: { name: string; to: string; icon: IconName }[] = [
  { name: 'Overview', to: '/admin', icon: 'grid' },
  { name: 'Events', to: '/admin/events', icon: 'calendar' },
  { name: 'Bookings', to: '/admin/bookings', icon: 'ticket' },
  { name: 'Banners', to: '/admin/banners', icon: 'image' },
  { name: 'Analytics', to: '/admin/analytics', icon: 'chart' },
  { name: 'Insights', to: '/admin/insights', icon: 'sparkle' },
];

function titleOf(path: string) {
  if (path === '/admin/events/new') return 'New event';
  if (/^\/admin\/events\/.+\/edit$/.test(path)) return 'Edit event';
  return SECTIONS.find(({ to }) => to === path)?.name ?? 'Admin';
}

const item =
  'flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition-colors';

/** A dark frame holding the sections, round the light sheet that is worked on. */
export function AdminLayout() {
  const { pathname } = useLocation();
  const session = useSession();
  const signOut = useSignOut();
  const title = titleOf(pathname);
  const editing = title === 'New event' || title === 'Edit event';

  return (
    <div className="bg-night min-h-dvh lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only z-50 bg-white p-3 text-black focus:not-sr-only focus:absolute"
      >
        Skip to content
      </a>

      <aside className="dark-surface flex flex-col gap-2 px-3 pt-3 text-white lg:sticky lg:top-0 lg:h-dvh lg:gap-6 lg:py-5">
        <div className="px-1">
          <Logo />
        </div>
        <nav
          aria-label="Admin sections"
          className="flex gap-1 overflow-x-auto pb-3 [scrollbar-width:none] lg:flex-col lg:overflow-visible lg:pb-0"
        >
          {SECTIONS.map(({ name, to, icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/admin'}
              className={({ isActive }) =>
                `${item} ${isActive ? 'bg-white text-black' : 'text-white/70 hover:bg-white/10 hover:text-white'}`
              }
            >
              <Icon name={icon} className="text-lg" />
              {name}
            </NavLink>
          ))}
        </nav>
        <Link
          to="/"
          className={`${item} mt-auto hidden text-white/70 hover:bg-white/10 hover:text-white lg:flex`}
        >
          <Icon name="back" className="text-lg" />
          View site
        </Link>
      </aside>

      <div className="bg-paper text-ink min-h-dvh rounded-t-3xl lg:my-3 lg:mr-3 lg:min-h-[calc(100dvh-1.5rem)] lg:rounded-3xl">
        <header className="flex items-center gap-3 px-4 pt-5 sm:px-8 sm:pt-7">
          <h1 className="mr-auto font-sans text-2xl font-bold tracking-tight normal-case [font-stretch:100%] sm:text-3xl">
            {title}
          </h1>
          {!editing && (
            <Link to="/admin/events/new" className="btn-primary px-4 sm:px-5">
              <Icon name="plus" />
              New event
            </Link>
          )}
          {session && <AccountMenu user={session.user} onSignOut={() => void signOut()} />}
        </header>
        <main id="main" className="px-4 py-6 sm:px-8">
          {session?.user.demo && (
            <p className="bg-brand/10 mb-5 rounded-xl px-4 py-3 text-sm">
              You are the demo admin: look anywhere you like, but changes are not saved and
              customers’ details are hidden.
            </p>
          )}
          <div key={pathname} className="page-enter">
            <Suspense fallback={<Loading label="Loading" />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}

import { Icon, type IconName } from '../../components/Icon';
import { Link } from 'react-router';
import { LogoImage } from '../header/Logo';

const COLUMNS: { title: string; icon: IconName; links: [label: string, to: string][] }[] = [
  {
    title: 'Explore',
    icon: 'compass',
    links: [
      ['All events', '/events'],
      ['Concerts', '/events?category=concert'],
      ['Sports', '/events?category=sports'],
      ['Movies', '/events?category=theatre'],
      ['Comedy', '/events?category=comedy'],
      ['Festivals', '/events?category=festival'],
      ['Workshops', '/events?category=workshop'],
    ],
  },
  {
    title: 'Your account',
    icon: 'user',
    links: [
      ['My bookings', '/bookings'],
      ['For you', '/recommendations'],
      ['Help centre', '/support'],
    ],
  },
  {
    title: 'Policies',
    icon: 'shield',
    links: [
      ['Booking', '/policies/booking'],
      ['Cancellation and refunds', '/policies/cancellation-and-refunds'],
      ['Privacy', '/policies/privacy'],
      ['Terms of use', '/policies/terms-of-use'],
      ['Event day guide', '/policies/event-day'],
      ['AI assistant', '/policies/ai-assistant'],
    ],
  },
];

export function Footer() {
  return (
    <footer className="dark-surface bg-night mt-16 text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-3 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <div className="sm:col-span-3 lg:col-span-1">
          <LogoImage alt="Bookit" className="h-14" />
          <p className="mt-4 max-w-xs text-sm text-white/70">
            Concerts, festivals, movies, comedy, sport and workshops across India. Find it, book it,
            be there.
          </p>
        </div>
        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <p className="mb-3 text-xs font-bold tracking-widest text-white/50 uppercase">
              <Icon name={column.icon} className="mr-1.5" />
              {column.title}
            </p>
            <ul className="space-y-2 text-sm">
              {column.links.map(([label, to]) => (
                <li key={to}>
                  <Link to={to} className="text-white/80 hover:text-white hover:underline">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-white/10">
        {/* Extra room below keeps the floating Ask AI button off the text. */}
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-3 px-4 pt-6 pb-24 text-xs text-white/60">
          <p>© {new Date().getFullYear()} Bookit</p>
          <p>A demonstration project with sample events; dates and prices are not real listings.</p>
          <Link to="/credits" className="underline hover:text-white">
            Photo credits
          </Link>
        </div>
      </div>
    </footer>
  );
}

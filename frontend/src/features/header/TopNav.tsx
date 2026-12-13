import { Link, useLocation } from 'react-router';
import { CategoryMenu } from './CategoryMenu';
import { eventsUrl, useCity } from './useCity';

const LINKS = [
  { label: 'Events', category: undefined },
  { label: 'Concerts', category: 'concert' },
  { label: 'Sports', category: 'sports' },
  { label: 'Movies', category: 'theatre' },
] as const;

/** All events and the main categories. The chosen city is carried into every link. */
export function TopNav({ className = '' }: { className?: string }) {
  const city = useCity();
  const location = useLocation();
  const chosen = new URLSearchParams(location.search).get('category') ?? '';

  return (
    <nav
      aria-label="Browse"
      className={`flex flex-nowrap items-center gap-x-5 sm:gap-x-6 ${className}`}
    >
      {LINKS.map(({ label, category }) => {
        const active = location.pathname === '/events' && chosen === (category ?? '');
        const link = (
          <Link
            key={label}
            to={eventsUrl(city, { category })}
            aria-current={active ? 'page' : undefined}
            className={`border-b-2 py-1 text-[clamp(0.875rem,4vw,1rem)] font-semibold sm:text-sm whitespace-nowrap ${
              active ? 'border-brand text-ink' : 'text-ink/70 hover:text-ink border-transparent'
            }`}
          >
            {label}
          </Link>
        );
        if (label !== 'Events') return link;
        // The arrow belongs to "Events", so the two count as one item when spacing the bar.
        return (
          <div key={label} className="flex items-center">
            {link}
            <CategoryMenu />
          </div>
        );
      })}
    </nav>
  );
}

import { Link } from 'react-router';

export function Logo() {
  return (
    <Link to="/" aria-label="Bookit home" className="flex items-center gap-2">
      <svg viewBox="0 0 36 26" className="text-brand h-7 w-9" aria-hidden="true">
        <path
          d="M3 2h30a1 1 0 0 1 1 1v6.2a3.8 3.8 0 0 0 0 7.6V23a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-6.2a3.8 3.8 0 0 0 0-7.6V3a1 1 0 0 1 1-1Z"
          fill="currentColor"
        />
        <path d="M23 5v16" stroke="#fff" strokeWidth="1.6" strokeDasharray="2.2 2.2" />
        <circle cx="12.5" cy="13" r="3.4" fill="#fff" />
      </svg>
      <span className="poster text-4xl">
        Book<span className="text-brand">it</span>
      </span>
    </Link>
  );
}

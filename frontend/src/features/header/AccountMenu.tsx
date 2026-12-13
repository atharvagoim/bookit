import { Icon } from '../../components/Icon';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { currentTheme, setTheme } from '../../lib/theme';
import type { User } from '../../lib/types';
import { apiUrl } from '../../api/client';

/** The avatar and the links that do not fit in the top bar. */
export function AccountMenu({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(() => currentTheme() === 'dark');
  const box = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const initial = user.name.trim().charAt(0).toUpperCase();
  const item = 'hover:bg-line/60 block rounded-lg px-3 py-2 text-sm font-semibold';

  return (
    <div ref={box} className="relative">
      <button
        ref={toggle}
        type="button"
        aria-label="Account menu"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        className="border-brand text-brand bg-brand/10 flex size-11 cursor-pointer items-center justify-center rounded-full border-2 text-lg font-bold"
      >
        {user.avatar ? (
          <img src={apiUrl(user.avatar)} alt="" className="size-full rounded-full object-cover" />
        ) : (
          initial || (
            <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true">
              <circle cx="12" cy="8" r="4" fill="currentColor" />
              <path d="M4 21a8 8 0 0 1 16 0z" fill="currentColor" />
            </svg>
          )
        )}
      </button>
      {open && (
        <div
          id={panelId}
          className="border-line absolute top-full right-0 z-30 mt-2 w-64 rounded-2xl border bg-card p-2 shadow-xl pop-in"
        >
          <Link to="/account" className={`${item} border-line mb-1 border-b`} onClick={close}>
            <Icon name="user" className="mr-1.5" />
            Account settings
          </Link>
          <Link to="/bookings" className={item} onClick={close}>
            <Icon name="ticket" className="mr-1.5" />
            My bookings
          </Link>
          <Link to="/support" className={item} onClick={close}>
            <Icon name="help" className="mr-1.5" />
            Help
          </Link>
          {user.role === 'admin' && (
            <Link to="/admin" className={item} onClick={close}>
              <Icon name="shield" className="mr-1.5" />
              Admin
            </Link>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={dark}
            onClick={() => {
              setTheme(dark ? 'light' : 'dark');
              setDark(!dark);
            }}
            className={`${item} border-line flex w-full cursor-pointer items-center justify-between border-t`}
          >
            <span>
              <Icon name="moon" className="mr-1.5" />
              Dark mode
            </span>
            <span
              aria-hidden="true"
              className={`flex h-5 w-9 rounded-full p-0.5 transition-colors ${dark ? 'bg-brand' : 'bg-ink/20'}`}
            >
              <span
                className={`size-4 rounded-full bg-white transition-transform ${dark ? 'translate-x-4' : ''}`}
              />
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              close();
              onSignOut();
            }}
            className={`${item} text-flame-dark hover:bg-flame/10 w-full cursor-pointer text-left`}
          >
            <Icon name="logout" className="mr-1.5" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

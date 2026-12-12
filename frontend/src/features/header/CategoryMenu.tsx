import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { categoryLabel } from '../../lib/format';
import { CATEGORIES } from '../../lib/types';
import { eventsUrl, useCity } from './useCity';

/** Categories that already have their own link in the top bar are not repeated here. */
const IN_THE_BAR = new Set(['concert', 'sports', 'theatre']);
const MENU_CATEGORIES = CATEGORIES.filter((category) => !IN_THE_BAR.has(category)).sort();

/** The other categories, in a list under "Events". Opens on hover, or on click for touch and keyboard. */
export function CategoryMenu() {
  // A list opened by hovering closes when the pointer leaves; a clicked one stays until dismissed.
  const [open, setOpen] = useState<'no' | 'hover' | 'click'>('no');
  const box = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const city = useCity();
  const close = () => setOpen('no');

  useEffect(() => {
    if (open === 'no') return;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen('no');
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen('no');
      toggle.current?.focus();
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const item = 'hover:bg-line/60 block rounded-lg px-3 py-2 text-sm font-semibold';

  return (
    <div
      ref={box}
      className="relative -ml-5"
      onMouseEnter={() => setOpen((state) => (state === 'no' ? 'hover' : state))}
      onMouseLeave={() => setOpen((state) => (state === 'hover' ? 'no' : state))}
    >
      <button
        ref={toggle}
        type="button"
        aria-label="Browse categories"
        aria-expanded={open !== 'no'}
        aria-controls={listId}
        onClick={() => setOpen((state) => (state === 'click' ? 'no' : 'click'))}
        className="flex size-6 cursor-pointer items-center justify-center rounded-full"
      >
        <svg viewBox="0 0 12 8" className="w-3" aria-hidden="true">
          <path
            d="m1 1.5 5 5 5-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </button>
      {open !== 'no' && (
        // The padding bridges the gap to the button, so the pointer can travel down to the list.
        <div id={listId} className="absolute top-full -left-14 z-30 w-52 pt-2">
          <ul
            aria-label="Categories"
            className="border-line rounded-2xl border bg-white p-2 shadow-xl"
          >
            <li>
              <Link to={eventsUrl(city)} className={item} onClick={close}>
                All events
              </Link>
            </li>
            {MENU_CATEGORIES.map((category) => (
              <li key={category}>
                <Link to={eventsUrl(city, { category })} className={item} onClick={close}>
                  {categoryLabel(category)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

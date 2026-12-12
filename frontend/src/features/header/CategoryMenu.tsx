import { useId } from 'react';
import { Link } from 'react-router';
import { categoryLabel } from '../../lib/format';
import { CATEGORIES } from '../../lib/types';
import { eventsUrl, useCity } from './useCity';
import { menuItem, menuPanel, useDropdown } from './useDropdown';

/** Categories that already have their own link in the top bar are not repeated here. */
const IN_THE_BAR = new Set(['concert', 'sports', 'theatre']);
const MENU_CATEGORIES = CATEGORIES.filter((category) => !IN_THE_BAR.has(category)).sort();

/** The other categories, in a list under "Events". */
export function CategoryMenu() {
  const listId = useId();
  const city = useCity();
  const { open, close, boxProps, toggleProps } = useDropdown();

  return (
    <div {...boxProps} className="relative -mr-1.5">
      <button
        {...toggleProps}
        type="button"
        aria-label="Browse categories"
        aria-expanded={open}
        aria-controls={listId}
        className="flex size-6 cursor-pointer items-center justify-center rounded-full"
      >
        <svg viewBox="0 0 12 8" className="w-2" aria-hidden="true">
          <path
            d="m1 1.5 5 5 5-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </button>
      {open && (
        // The padding bridges the gap to the button, so the pointer can travel down to the list.
        <div id={listId} className="absolute top-full -left-14 z-30 w-52 pt-2">
          <ul aria-label="Categories" className={menuPanel}>
            <li>
              <Link to={eventsUrl(city)} className={menuItem} onClick={close}>
                All events
              </Link>
            </li>
            {MENU_CATEGORIES.map((category) => (
              <li key={category}>
                <Link to={eventsUrl(city, { category })} className={menuItem} onClick={close}>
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

import { useId } from 'react';
import { menuItem, menuPanel, useDropdown } from '../header/useDropdown';

/** The empty value is the server's default order. */
const ORDERS = [
  ['', 'Soonest first'],
  ['latest', 'Latest first'],
  ['price_asc', 'Price: low to high'],
  ['price_desc', 'Price: high to low'],
] as const;

export function SortMenu({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const listId = useId();
  const { open, close, boxProps, toggleProps } = useDropdown();
  const shown = ORDERS.find(([order]) => order === value)?.[1] ?? ORDERS[0][1];

  return (
    <div {...boxProps} className={`relative ${className ?? ''}`}>
      <button
        {...toggleProps}
        type="button"
        aria-label={`Sort by: ${shown}`}
        aria-expanded={open}
        aria-controls={listId}
        className="border-line hover:border-brand flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm"
      >
        <span className="text-muted hidden min-[360px]:inline">Sort by</span>
        <span className="text-brand font-semibold">{shown}</span>
        <svg viewBox="0 0 12 8" className="text-brand w-3" aria-hidden="true">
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
        <div
          id={listId}
          className="absolute top-full left-0 z-30 w-52 pt-2 lg:right-0 lg:left-auto"
        >
          <ul aria-label="Sort orders" className={menuPanel}>
            {ORDERS.map(([order, label]) => (
              <li key={label}>
                <button
                  type="button"
                  aria-current={order === value ? 'true' : undefined}
                  onClick={() => {
                    close();
                    onChange(order);
                  }}
                  className={`${menuItem} ${order === value ? 'bg-line/60' : ''}`}
                >
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

import { Icon, type IconName } from '../../components/Icon';
import { useId } from 'react';
import { categoryLabel } from '../../lib/format';
import { CATEGORIES } from '../../lib/types';
import { datePresets, PRICE_RANGES } from './filterOptions';
import type { Filters } from './filters';

interface Option {
  label: string;
  values: Partial<Filters>;
}

/** One card of choices. Picking the chosen one again switches it off. */
function Group({
  title,
  icon,
  options,
  filters,
  empty,
  onChange,
}: {
  title: string;
  icon: IconName;
  options: Option[];
  filters: Filters;
  /** The same fields with nothing chosen. */
  empty: Partial<Filters>;
  onChange: (values: Partial<Filters>) => void;
}) {
  const titleId = useId();
  const keys = Object.keys(empty) as (keyof Filters)[];
  const used = keys.some((key) => filters[key]);

  return (
    <div role="group" aria-labelledby={titleId} className="panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <p id={titleId} className={`text-sm font-bold ${used ? 'text-brand' : ''}`}>
          <Icon name={icon} className="mr-1.5" />
          {title}
        </p>
        {used && (
          <button
            type="button"
            aria-label={`Clear ${title.toLowerCase()}`}
            onClick={() => onChange(empty)}
            className="text-muted cursor-pointer text-xs font-semibold hover:underline"
          >
            Clear
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map(({ label, values }) => {
          const on = keys.every((key) => filters[key] === (values[key] ?? ''));
          return (
            <button
              key={label}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? empty : values)}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm ${
                on
                  ? 'border-brand bg-brand text-white'
                  : 'border-line text-brand hover:border-brand'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Opens the filters where there is no room to keep them beside the events. */
export function FiltersButton({
  shown,
  controls,
  onToggle,
}: {
  shown: boolean;
  controls: string;
  onToggle: () => void;
}) {
  const name = shown ? 'Hide filters' : 'Show filters';

  return (
    <button
      type="button"
      aria-label={name}
      title={name}
      aria-expanded={shown}
      aria-controls={controls}
      onClick={onToggle}
      className={`ml-auto flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold lg:hidden ${
        shown ? 'border-brand bg-brand text-white' : 'border-line text-brand hover:border-brand'
      }`}
    >
      <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
        <path
          d="M4 5h16l-6 7.5V19l-4 2v-8.5z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
      Filters
    </button>
  );
}

export function FilterSidebar({
  id,
  shown,
  className,
  filters,
  onChange,
}: {
  id: string;
  /** Only matters on narrow screens; wide ones always show the filters. */
  shown: boolean;
  className?: string;
  filters: Filters;
  onChange: (values: Partial<Filters>) => void;
}) {
  const shared = { filters, onChange };

  return (
    <aside
      id={id}
      aria-label="Filters"
      className={`h-fit lg:sticky lg:top-6 lg:block ${shown ? 'block' : 'hidden'} ${className ?? ''}`}
    >
      <div className="space-y-3">
        <Group
          {...shared}
          title="Date"
          icon="calendar"
          empty={{ from: '', to: '' }}
          options={datePresets().map(({ label, from, to }) => ({ label, values: { from, to } }))}
        />
        <Group
          {...shared}
          title="Categories"
          icon="grid"
          empty={{ category: '' }}
          options={CATEGORIES.map((category) => ({
            label: categoryLabel(category),
            values: { category },
          }))}
        />
        <Group
          {...shared}
          title="Price"
          icon="rupee"
          empty={{ minPrice: '', maxPrice: '' }}
          options={PRICE_RANGES.map(({ label, ...values }) => ({ label, values }))}
        />
      </div>
    </aside>
  );
}

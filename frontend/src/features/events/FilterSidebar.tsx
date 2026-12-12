import { useId, useState } from 'react';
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
  options,
  filters,
  empty,
  onChange,
}: {
  title: string;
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

export function FilterSidebar({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange: (values: Partial<Filters>) => void;
}) {
  const [shown, setShown] = useState(false);
  const bodyId = useId();
  const shared = { filters, onChange };
  const toggleName = shown ? 'Hide filters' : 'Show filters';

  return (
    <aside aria-label="Filters" className="h-fit lg:sticky lg:top-6">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xl font-bold">Filters</p>
        <button
          type="button"
          aria-expanded={shown}
          aria-controls={bodyId}
          onClick={() => setShown(!shown)}
          aria-label={toggleName}
          title={toggleName}
          className={`grid size-11 cursor-pointer place-items-center rounded-full border lg:hidden ${
            shown ? 'border-brand bg-brand text-white' : 'border-line text-brand hover:border-brand'
          }`}
        >
          <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
            <path
              d="M4 5h16l-6 7.5V19l-4 2v-8.5z"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
      <div id={bodyId} className={`space-y-3 lg:block ${shown ? 'block' : 'hidden'}`}>
        <Group
          {...shared}
          title="Date"
          empty={{ from: '', to: '' }}
          options={datePresets().map(({ label, from, to }) => ({ label, values: { from, to } }))}
        />
        <Group
          {...shared}
          title="Categories"
          empty={{ category: '' }}
          options={CATEGORIES.map((category) => ({
            label: categoryLabel(category),
            values: { category },
          }))}
        />
        <Group
          {...shared}
          title="Price"
          empty={{ minPrice: '', maxPrice: '' }}
          options={PRICE_RANGES.map(({ label, ...values }) => ({ label, values }))}
        />
      </div>
    </aside>
  );
}

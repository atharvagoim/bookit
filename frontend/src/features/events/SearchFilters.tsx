import { useState, type FormEvent } from 'react';
import { Field } from '../../components/Field';
import { Notice } from '../../components/states';
import { capitalise } from '../../lib/format';
import { CATEGORIES } from '../../lib/types';
import { FILTER_KEYS, filterError, type Filters } from './filters';

export function SearchFilters({
  value,
  onApply,
}: {
  value: Filters;
  onApply: (filters: Filters) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  // On small screens the secondary filters start collapsed so results stay visible.
  const [expanded, setExpanded] = useState(FILTER_KEYS.slice(1).some((key) => value[key]));
  const extra = expanded ? 'grid' : 'hidden md:grid';

  const bind = (key: keyof Filters) => ({
    value: draft[key],
    onChange: (e: { target: { value: string } }) => setDraft({ ...draft, [key]: e.target.value }),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const problem = filterError(draft);
    setError(problem);
    if (!problem) onApply(draft);
  }

  function clear() {
    const empty = Object.fromEntries(FILTER_KEYS.map((key) => [key, ''])) as Filters;
    setDraft(empty);
    setError(null);
    onApply(empty);
  }

  return (
    <form
      onSubmit={submit}
      role="search"
      aria-label="Filter events"
      className="panel mb-8 grid gap-4 p-5"
    >
      <Field label="Event name">
        <input className="input" type="search" placeholder="Any name" {...bind('name')} />
      </Field>
      <div id="more-filters" className={`gap-4 md:grid-cols-2 ${extra}`}>
        <Field label="Venue">
          <input className="input" type="search" placeholder="Any venue" {...bind('venue')} />
        </Field>
        <Field label="Category">
          <select className="input" {...bind('category')}>
            <option value="">All categories</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {capitalise(category)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className={`grid-cols-2 gap-4 md:grid-cols-4 ${extra}`}>
        <Field label="From date">
          <input className="input" type="date" {...bind('from')} />
        </Field>
        <Field label="To date">
          <input className="input" type="date" {...bind('to')} />
        </Field>
        <Field label="Min price (₹)">
          <input className="input" type="number" min="0" step="0.01" {...bind('minPrice')} />
        </Field>
        <Field label="Max price (₹)">
          <input className="input" type="number" min="0" step="0.01" {...bind('maxPrice')} />
        </Field>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap justify-end gap-3">
        <button
          type="button"
          className="btn-secondary mr-auto md:hidden"
          aria-expanded={expanded}
          aria-controls="more-filters"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? 'Fewer filters' : 'More filters'}
        </button>
        <button type="button" className="btn-secondary" onClick={clear}>
          Clear
        </button>
        <button type="submit" className="btn-primary">
          Search
        </button>
      </div>
    </form>
  );
}

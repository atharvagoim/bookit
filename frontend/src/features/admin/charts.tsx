import type { ReactNode } from 'react';

/**
 * The overview's smaller charts. Each shows one measure, so one colour does for all of them and
 * the title says what it is. Every value is written out, so nothing depends on pointing at a bar.
 */
export function ChartCard({
  title,
  about,
  empty,
  children,
}: {
  title: string;
  about: string;
  /** Said instead of the chart when there is nothing to draw. */
  empty?: string | false;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="panel flex flex-col p-4">
      <h2 className="font-sans text-base font-bold tracking-tight normal-case [font-stretch:100%]">
        {title}
      </h2>
      <p className="text-muted mb-3 text-xs">{about}</p>
      {empty ? <p className="text-muted text-sm">{empty}</p> : children}
    </section>
  );
}

export interface Bar {
  label: string;
  value: number;
  /** The value as it should read, e.g. ₹1,200. */
  shown: string;
  /** A second fact, quieter: "12 tickets". */
  more?: string;
}

/** Amounts compared by length, biggest first, each named above its own bar. */
export function Bars({ bars }: { bars: Bar[] }) {
  const top = Math.max(...bars.map((bar) => bar.value), 1);
  return (
    <ul className="space-y-2">
      {bars.map((bar) => (
        <li key={bar.label} className="group text-sm">
          <div className="mb-1 flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate font-medium">{bar.label}</span>
            {bar.more && <span className="text-muted text-xs">{bar.more}</span>}
            <span className="font-semibold tabular-nums">{bar.shown}</span>
          </div>
          <div
            aria-hidden="true"
            className="bg-brand h-2 min-w-0.5 rounded-r transition-opacity group-hover:opacity-75"
            style={{ width: `${(bar.value / top) * 100}%` }}
          />
        </li>
      ))}
    </ul>
  );
}

/** Counts side by side along one baseline, in an order that means something. */
export function Columns({ bars }: { bars: Bar[] }) {
  const top = Math.max(...bars.map((bar) => bar.value), 1);
  return (
    <ul className="flex min-h-32 flex-1 gap-2">
      {bars.map((bar) => (
        <li key={bar.label} className="group flex flex-1 flex-col items-center text-center text-xs">
          <div className="border-line flex w-full flex-1 flex-col items-center justify-end border-b">
            <span className="mb-1 font-semibold tabular-nums">{bar.shown}</span>
            <div
              aria-hidden="true"
              className="bg-brand w-6 max-w-full rounded-t transition-opacity group-hover:opacity-75"
              // Short of the full height, to leave room for the figure on top.
              style={{ height: `${(bar.value / top) * 80}%` }}
            />
          </div>
          <span className="text-muted pt-1.5 whitespace-nowrap">{bar.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** The shape of the period behind a figure. The figure itself is beside it, so this is decoration. */
export function Sparkline({ values }: { values: number[] }) {
  const top = Math.max(...values, 1);
  const last = Math.max(values.length - 1, 1);
  const line = values
    .map((value, i) => `${i ? 'L' : 'M'}${(i / last) * 100} ${30 - (value / top) * 28}`)
    .join('');
  return (
    <svg
      viewBox="0 0 100 31"
      preserveAspectRatio="none"
      aria-hidden="true"
      data-sparkline
      className="h-6 w-full"
    >
      <path
        d={line}
        fill="none"
        strokeWidth="1.5"
        strokeLinejoin="round"
        className="stroke-ink/60"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

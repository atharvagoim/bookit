import type { Category } from '../../lib/types';

const PALETTES: Record<Category, [string, string, string]> = {
  concert: ['#2b1a4a', '#e4572e', '#f3c969'],
  conference: ['#0f3d3e', '#7fc8a9', '#f2e3c6'],
  sports: ['#14452f', '#e9d758', '#f6f2ea'],
  theatre: ['#5a1020', '#e8a87c', '#f6e7d8'],
  comedy: ['#1d3557', '#ffb703', '#fb8500'],
  festival: ['#7b2d26', '#f4a259', '#5b8e7d'],
  workshop: ['#3d405b', '#e07a5f', '#f2cc8f'],
};

const hash = (text: string) =>
  [...text].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 7);

/** Original generated poster art: stable per event, no external images or licences. */
export function EventArt({
  seed,
  category,
  className,
  shape = 'wide',
}: {
  seed: string;
  category: Category;
  className?: string;
  /** "portrait" draws for a tall poster instead of cropping the wide drawing. */
  shape?: 'wide' | 'portrait';
}) {
  const [base, accent, highlight] = PALETTES[category];
  const h = hash(seed);
  const tall = shape === 'portrait';
  const [width, height] = tall ? [200, 300] : [400, 220];
  const x = tall ? 55 + (h % 90) : 60 + (h % 280);
  const y = tall ? 80 + ((h >>> 8) % 100) : 40 + ((h >>> 8) % 140);
  const tilt = ((h >>> 16) % 50) - 25;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid slice"
      className={className}
      aria-hidden="true"
    >
      <rect width={width} height={height} fill={base} />
      <g transform={`rotate(${tilt} ${width / 2} ${height / 2})`}>
        {[0, 1, 2, 3, 4].map((i) => (
          <rect
            key={i}
            x={-80}
            y={20 + i * (tall ? 64 : 52)}
            width={560}
            height={6 + ((h >>> (i * 3)) % 14)}
            fill={highlight}
            opacity={0.16}
          />
        ))}
      </g>
      <circle cx={x} cy={y} r={(tall ? 56 : 72) + (h % 30)} fill={accent} />
      <circle
        cx={x}
        cy={y}
        r={(tall ? 30 : 38) + (h % 16)}
        fill="none"
        stroke={base}
        strokeWidth="10"
      />
      <circle cx={width - x} cy={height - y} r={tall ? 22 : 26} fill={highlight} />
    </svg>
  );
}

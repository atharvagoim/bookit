import { formatPrice } from '../../lib/format';
import type { StandInfo } from '../../lib/types';

/** One colour per stand, shared by the list and the map. */
export const STAND_COLOURS: Record<string, string> = {
  PAV: '#8b3fd9',
  MAIN: '#8b3fd9',
  ELITE: '#ec77d4',
  CLUB: '#7fd0f5',
  EAST: '#f6b26b',
  WEST: '#48c7c9',
  NORTH: '#a9dc6a',
  SOUTH: '#c9b4ef',
  UPPER: '#c4c4cc',
};

/** Cricket stands clockwise from the top. */
const RING = ['NORTH', 'CLUB', 'ELITE', 'EAST', 'PAV', 'SOUTH', 'WEST', 'UPPER'];

/** A slice of the ring between two angles, in degrees clockwise from the top. */
function slice(from: number, to: number) {
  const at = (angle: number, radius: number) => {
    const radians = ((angle - 90) * Math.PI) / 180;
    return `${(200 + radius * Math.cos(radians)).toFixed(1)} ${(200 + radius * Math.sin(radians)).toFixed(1)}`;
  };
  return `M${at(from, 195)} A195 195 0 0 1 ${at(to, 195)} L${at(to, 112)} A112 112 0 0 0 ${at(from, 112)}Z`;
}

const slicePoint = (index: number) => {
  const radians = ((index * 45 - 90) * Math.PI) / 180;
  return [200 + 154 * Math.cos(radians), 200 + 154 * Math.sin(radians)] as const;
};

/** Where each football stand is drawn, and where its label goes. */
const FOOTBALL: Record<string, { points: string; label: [number, number] }> = {
  NORTH: { points: '80,20 320,20 290,75 110,75', label: [200, 45] },
  EAST: { points: '325,24 385,80 385,240 325,296 295,240 295,80', label: [346, 160] },
  MAIN: { points: '110,245 290,245 320,300 80,300', label: [200, 272] },
  WEST: { points: '75,24 105,80 105,240 75,296 15,240 15,80', label: [58, 160] },
  SOUTH: { points: '80,306 320,306 290,355 110,355', label: [200, 332] },
};

/**
 * The ground seen from above. Clicking a stand is a shortcut for mouse users; the list beside it
 * holds the accessible controls, so the drawing is a single labelled image.
 */
export function GroundMap({
  ground,
  stands,
  chosen,
  onChoose,
}: {
  ground: 'cricket' | 'football';
  stands: StandInfo[];
  chosen?: string;
  onChoose: (code: string) => void;
}) {
  const look = (stand: StandInfo) => ({
    'data-stand': stand.code,
    fill: STAND_COLOURS[stand.code],
    opacity: stand.available === 0 ? 0.3 : chosen && chosen !== stand.code ? 0.55 : 1,
    stroke: chosen === stand.code ? '#111' : '#fff',
    strokeWidth: chosen === stand.code ? 3 : 2,
    onClick: stand.available ? () => onChoose(stand.code) : undefined,
    className: stand.available ? 'cursor-pointer' : '',
  });
  const label = (stand: StandInfo, x: number, y: number) => (
    <g className="pointer-events-none" textAnchor="middle" fill="#111" fontWeight="700">
      <rect x={x - 33} y={y - 15} width="66" height="30" rx="6" fill="#fff" opacity="0.85" />
      <text x={x} y={y - 2} fontSize="10">
        {stand.name.replace(' Stand', '')}
      </text>
      <text x={x} y={y + 11} fontSize="10">
        {formatPrice(stand.price)}
      </text>
    </g>
  );

  return (
    <svg
      viewBox={ground === 'cricket' ? '0 0 400 400' : '0 0 400 375'}
      role="img"
      aria-label={`Map of the ${ground} ground`}
      className="mx-auto w-full max-w-xl"
    >
      {ground === 'cricket' ? (
        <>
          <circle cx="200" cy="200" r="105" fill="#5a9e2f" />
          <circle cx="200" cy="200" r="92" fill="none" stroke="#fff" strokeOpacity="0.6" />
          <rect x="192" y="168" width="16" height="64" rx="2" fill="#e8c88a" />
          {stands.map((stand) => {
            const index = RING.indexOf(stand.code);
            const [x, y] = slicePoint(index);
            return (
              <g key={stand.code}>
                <path d={slice(index * 45 - 22.5, index * 45 + 22.5)} {...look(stand)} />
                {label(stand, x, y)}
              </g>
            );
          })}
        </>
      ) : (
        <>
          <rect x="110" y="80" width="180" height="160" rx="6" fill="#4d9a2a" />
          <g fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth="1.5">
            <rect x="120" y="90" width="160" height="140" />
            <line x1="200" y1="90" x2="200" y2="230" />
            <circle cx="200" cy="160" r="22" />
            <rect x="120" y="125" width="30" height="70" />
            <rect x="250" y="125" width="30" height="70" />
          </g>
          {stands.map((stand) => {
            const shape = FOOTBALL[stand.code]!;
            return (
              <g key={stand.code}>
                <polygon points={shape.points} {...look(stand)} />
                {label(stand, ...shape.label)}
              </g>
            );
          })}
        </>
      )}
    </svg>
  );
}

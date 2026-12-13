const SIZE = 25;
const CORNERS = [
  [0, 0],
  [SIZE - 7, 0],
  [0, SIZE - 7],
];

/**
 * A picture of a QR code, not a real one: the three corner squares, and a pattern that is always
 * the same for the same text. A scanner reads nothing from it.
 */
export function MockQr({ value, className }: { value: string; className?: string }) {
  let state = [...value].reduce((hash, c) => Math.imul(hash ^ c.charCodeAt(0), 16777619), 1);
  const bit = () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return state >>> 31 === 1;
  };
  // The squares, and a clear edge of one around each.
  const inCorner = (x: number, y: number) =>
    CORNERS.some(([cx, cy]) => x >= cx! - 1 && x <= cx! + 7 && y >= cy! - 1 && y <= cy! + 7);

  let dots = '';
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (!inCorner(x, y) && bit()) dots += `M${x} ${y}h1v1h-1z`;
    }
  }

  return (
    <svg
      role="img"
      aria-label="Ticket QR code"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      shapeRendering="crispEdges"
      className={className}
    >
      <path d={dots} />
      {CORNERS.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <path d={`M${x} ${y}h7v7h-7zM${x! + 1} ${y! + 1}v5h5v-5z`} fillRule="evenodd" />
          <rect x={x! + 2} y={y! + 2} width="3" height="3" />
        </g>
      ))}
    </svg>
  );
}

/** Line icons on a 24 grid, drawn with the text's own colour. */
const PATHS = {
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4m8-4v4',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4v5l3 2',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zm0-13.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3m10-4h3v1a3 3 0 0 1-3 3m-5 1v5m-4 3h8',
  film: 'M4 4h16v16H4zM8 4v16m8-16v16M4 9h4m-4 6h4m8-6h4m-4 6h4',
  mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0m-6 6v4m-4 0h8',
  flag: 'M5 21V4m0 1h11l-2 4 2 4H5',
  tool: 'M14.5 4.5a5 5 0 0 0-5.800 6.500L3 16.700 7.300 21l5.700-5.700a5 5 0 0 0 6.500-5.800l-3 3-3.500-.7-.7-3.500z',
  ticket: 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v2m0 2v2m0 2v2',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21a8 8 0 0 1 16 0',
  sparkle:
    'M11 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zm8 12l.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8z',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.3-1 .9-1 1.700m0 3v.01',
  shield: 'M12 3l8 3v5c0 5-3.500 8.500-8 10-4.500-1.500-8-5-8-10V6z',
  moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z',
  logout: 'M10 4H5v16h5m5-12 4 4-4 4m4-4H9',
  grid: 'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
  rupee: 'M6 4h12M6 9h12M8 4c8 0 8 10 0 10H6l8 7',
  compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm3.500 5.500-2 5-5 2 2-5z',
  mail: 'M3 6h18v12H3zm0 1 9 7 9-7',
  lock: 'M6 11h12v9H6zm2 0V8a4 4 0 0 1 8 0v3',
  device: 'M7 3h10v18H7zm4 15h2',
  back: 'M19 12H5m7-7-7 7 7 7',
  eye: 'M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  eyeOff:
    'M4 4l16 16M9.500 5.300A10 10 0 0 1 12 5c6.500 0 10 7 10 7a18 18 0 0 1-3 3.800M6 7.500A18 18 0 0 0 2 12s3.500 7 10 7a10 10 0 0 0 4-.8M10 10a3 3 0 0 0 4 4',
  send: 'M21 3 10 14M21 3l-7 18-4-7-7-4z',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.500 10 17l9-10',
  plus: 'M12 5v14M5 12h14',
  edit: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  trash: 'M4 7h16M10 4h4m-8 3 1 13h10l1-13M10 11v5m4-5v5',
  image: 'M4 5h16v14H4zm0 11 5-5 4 4 2-2 5 5M15.500 9v.01',
  chart: 'M4 20h16M7 16v-5m5 5V6m5 10v-8',
  tag: 'M4 4h8l8 8-8 8-8-8zm4 4v.01',
} as const;

export type IconName = keyof typeof PATHS;

/** Decoration beside words that already say it, so screen readers skip it. */
export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-icon={name}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block size-[1.1em] shrink-0 align-[-0.15em] ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

const CATEGORY: Record<string, IconName> = {
  concert: 'music',
  sports: 'trophy',
  theatre: 'film',
  comedy: 'mic',
  festival: 'flag',
  workshop: 'tool',
};
export const categoryIcon = (category: string): IconName => CATEGORY[category] ?? 'calendar';

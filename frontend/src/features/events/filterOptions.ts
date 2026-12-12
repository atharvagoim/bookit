const iso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const plusDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** The quick date choices, as calendar days in the viewer's time zone. */
export function datePresets(now = new Date()) {
  const weekday = now.getDay(); // 0 is Sunday
  const saturday = weekday === 0 ? now : plusDays(now, 6 - weekday);
  const sunday = weekday === 0 ? now : plusDays(saturday, 1);
  const tomorrow = plusDays(now, 1);
  return [
    { label: 'Today', from: iso(now), to: iso(now) },
    { label: 'Tomorrow', from: iso(tomorrow), to: iso(tomorrow) },
    { label: 'This weekend', from: iso(saturday), to: iso(sunday) },
  ];
}

export const PRICE_RANGES = [
  { label: 'Free', minPrice: '', maxPrice: '0' },
  { label: '₹0 – ₹500', minPrice: '', maxPrice: '500' },
  { label: '₹501 – ₹2,000', minPrice: '500.01', maxPrice: '2000' },
  { label: 'Above ₹2,000', minPrice: '2000.01', maxPrice: '' },
];

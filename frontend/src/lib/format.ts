const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

/** Intl accepts decimal strings exactly, so amounts never pass through a float. */
export function formatMoney(amount: string): string {
  return /^0+(\.0+)?$/.test(amount) ? 'Free' : rupees.format(amount as unknown as number);
}

/** Live preview only; the server computes the amount that is charged and stored. */
export function multiplyMoney(unitPrice: string, quantity: number): string {
  const [whole = '0', fraction = ''] = unitPrice.split('.');
  const total = (BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))) * BigInt(quantity);
  return `${total / 100n}.${(total % 100n).toString().padStart(2, '0')}`;
}

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );

export const hasStarted = (iso: string) => new Date(iso).getTime() <= Date.now();

export const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Value for <input type="datetime-local">, in the viewer's time zone. */
export function toLocalInput(iso: string): string {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** Events are stored as "venue, city"; the city is whatever follows the last comma. */
export const cityOf = (venue: string): string => {
  const parts = venue
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.at(-1) ?? venue.trim();
};

/** "Sat, 22 Mar", for the strip on a poster. */
export const formatShortDate = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }).format(
    new Date(iso),
  );

/** A price without the empty paise: "₹2,500", but "₹450.50" and "Free". */
export const formatPrice = (amount: string) => formatMoney(amount).replace(/\.00$/, '');

/** How a category is shown. "theatre" is called Movies on screen; the stored value is unchanged. */
export const categoryLabel = (category: string): string =>
  category === 'theatre' ? 'Movies' : capitalise(category);

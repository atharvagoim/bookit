export const FILTER_KEYS = [
  'name',
  'venue',
  'category',
  'from',
  'to',
  'minPrice',
  'maxPrice',
] as const;
export type Filters = Record<(typeof FILTER_KEYS)[number], string>;

export const readFilters = (params: URLSearchParams): Filters =>
  Object.fromEntries(FILTER_KEYS.map((key) => [key, params.get(key) ?? ''])) as Filters;

/** Drops blanks and turns picked days into the viewer's local day boundaries. */
export function toSearchParams(filters: Filters): Record<string, string> {
  const params: Record<string, string> = {};
  for (const key of FILTER_KEYS) {
    const value = filters[key].trim();
    if (!value) continue;
    if (key === 'from') params[key] = new Date(`${value}T00:00:00`).toISOString();
    else if (key === 'to') params[key] = new Date(`${value}T23:59:59.999`).toISOString();
    else params[key] = value;
  }
  return params;
}

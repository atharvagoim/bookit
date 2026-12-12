import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { datePresets, PRICE_RANGES } from '../features/events/filterOptions';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const found = { 'GET /api/events/search': page([anEvent()]) };
const lastQuery = (calls: { path: string }[]) =>
  Object.fromEntries(
    new URLSearchParams(
      calls
        .filter((c) => c.path.startsWith('/api/events/search'))
        .at(-1)!
        .path.split('?')[1],
    ),
  );
// Local midday, so the calendar day is the same in every time zone.
const day = (date: number) => new Date(2027, 2, date, 12);
const range = (date: number, label: string) =>
  datePresets(day(date)).find((p) => p.label === label)!;

async function open(path = '/events') {
  signIn();
  const calls = mockApi(found);
  const user = renderApp(path);
  await screen.findByText('Jazz Night');
  const side = within(screen.getByRole('complementary', { name: 'Filters' }));
  return { calls, user, side };
}

describe('date and price options', () => {
  it('gives today, tomorrow and the coming weekend (17 March 2027 is a Wednesday)', () => {
    expect(range(17, 'Today')).toMatchObject({ from: '2027-03-17', to: '2027-03-17' });
    expect(range(17, 'Tomorrow')).toMatchObject({ from: '2027-03-18', to: '2027-03-18' });
    expect(range(17, 'This weekend')).toMatchObject({ from: '2027-03-20', to: '2027-03-21' });
  });

  it('keeps the weekend to what is left of it', () => {
    expect(range(20, 'This weekend')).toMatchObject({ from: '2027-03-20', to: '2027-03-21' });
    expect(range(21, 'This weekend')).toMatchObject({ from: '2027-03-21', to: '2027-03-21' });
  });

  it('has price bands without gaps between them', () => {
    expect(PRICE_RANGES.map(({ minPrice, maxPrice }) => [minPrice, maxPrice])).toEqual([
      ['', '0'],
      ['', '500'],
      ['500.01', '2000'],
      ['2000.01', ''],
    ]);
  });
});

describe('filters beside the events', () => {
  it('sits next to the events with date, category and price groups', async () => {
    const { side } = await open();
    for (const name of ['Date', 'Categories', 'Price']) {
      expect(side.getByRole('group', { name })).toBeInTheDocument();
    }
    for (const name of ['Today', 'Tomorrow', 'This weekend', 'Movies', 'Comedy', 'Free']) {
      expect(side.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'false');
    }
  });

  it('filters by category and can be switched off again', async () => {
    const { calls, user, side } = await open();
    const comedy = () => side.getByRole('button', { name: 'Comedy' });
    await user.click(comedy());
    await screen.findByText('Jazz Night');
    expect(comedy()).toHaveAttribute('aria-pressed', 'true');
    expect(lastQuery(calls)).toMatchObject({ category: 'comedy' });

    await user.click(comedy());
    await screen.findByText('Jazz Night');
    expect(comedy()).toHaveAttribute('aria-pressed', 'false');
    expect(lastQuery(calls).category).toBeUndefined();
  });

  it('filters by price band, keeping the other filters and going back to page one', async () => {
    const { calls, user, side } = await open('/events?venue=Pune&category=concert&page=3');
    await user.click(side.getByRole('button', { name: '₹501 – ₹2,000' }));
    await screen.findByText('Jazz Night');
    expect(lastQuery(calls)).toEqual({
      venue: 'Pune',
      category: 'concert',
      minPrice: '500.01',
      maxPrice: '2000',
      page: '1',
    });
  });

  it('filters by date', async () => {
    const { calls, user, side } = await open();
    await user.click(side.getByRole('button', { name: 'Today' }));
    await screen.findByText('Jazz Night');
    const { from, to } = lastQuery(calls);
    expect(new Date(from!).toDateString()).toBe(new Date().toDateString());
    expect(new Date(to!).toDateString()).toBe(new Date().toDateString());
  });

  it('clears one group from its own Clear button', async () => {
    const { calls, user, side } = await open('/events?category=comedy&maxPrice=500');
    const price = within(side.getByRole('group', { name: 'Price' }));
    await user.click(price.getByRole('button', { name: 'Clear price' }));
    await screen.findByText('Jazz Night');
    expect(lastQuery(calls)).toEqual({ category: 'comedy', page: '1' });
  });

  it('can be folded away on small screens, from a button that says Filters', async () => {
    const { user, side } = await open();
    const toggle = screen.getByRole('button', { name: 'Show filters' });
    expect(toggle).toHaveTextContent('Filters');
    expect(toggle.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(toggle.className).toContain('lg:hidden');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(screen.getByRole('button', { name: 'Hide filters' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(side.getByRole('group', { name: 'Price' })).toBeInTheDocument();
  });

  it('puts Sort by before the Filters button, so sorting is on the left on a phone', async () => {
    await open();
    const sort = screen.getByRole('button', { name: /^Sort by/ });
    const toggle = screen.getByRole('button', { name: 'Show filters' });
    expect(sort.compareDocumentPosition(toggle)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(toggle.parentElement).toBe(sort.parentElement!.parentElement);
    expect(toggle.className).toContain('ml-auto');
  });
});

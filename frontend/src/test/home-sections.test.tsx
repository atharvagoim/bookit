import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const many = Array.from({ length: 12 }, (_, i) => anEvent({ id: `u${i}`, name: `Show ${i}` }));
const picks = [
  anEvent({ id: 'p1', name: 'Picked One' }),
  anEvent({ id: 'p2', name: 'Picked Two' }),
];
const MINE = 'GET /api/recommendations';

async function home(mine?: { basis: 'history' | 'random'; events: typeof picks }) {
  signIn();
  mockApi({
    'GET /api/events': page(many),
    'GET /api/banners': { body: { data: [] } },
    ...(mine ? { [MINE]: { body: { data: mine } } } : {}),
  });
  renderApp('/');
  await screen.findByRole('heading', { name: 'More to explore' });
  // The picks are a request of their own and may arrive after the rest.
  if (mine?.events.length) await screen.findByRole('region', { name: 'Our recommendations' });
}
const section = (name: string) => screen.getByRole('region', { name });

describe('“More to explore” on a phone', () => {
  it('keeps its heading on one line, with the cards in one row to swipe', async () => {
    await home();
    const heading = screen.getByRole('heading', { name: 'More to explore' });
    expect(heading.className).toContain('whitespace-nowrap');
    expect(heading.className).toContain('text-2xl');
    expect(heading.className).toContain('sm:text-3xl');
    const row = within(section('More to explore')).getByRole('list');
    for (const part of ['flex', 'overflow-x-auto', 'sm:grid']) {
      expect(row.className).toContain(part);
    }
  });
});

describe('“Our recommendations” on the home page', () => {
  it('shows picks made from your bookings, saying so', async () => {
    await home({ basis: 'history', events: picks });
    const mine = within(section('Our recommendations'));
    expect(mine.getByText('Based on what you’ve booked')).toBeInTheDocument();
    expect(mine.getAllByRole('article')).toHaveLength(2);
    expect(mine.getByRole('list').className).toContain('overflow-x-auto');
  });

  it('says the picks are random until you have booked something', async () => {
    await home({ basis: 'random', events: picks });
    expect(
      within(section('Our recommendations')).getByText('A random pick until you book something'),
    ).toBeInTheDocument();
  });

  it('is left out when there is nothing to show', async () => {
    await home({ basis: 'random', events: [] });
    expect(screen.queryByRole('region', { name: 'Our recommendations' })).not.toBeInTheDocument();
  });
});

describe('the cinema hall on a desktop', () => {
  it('is compact', async () => {
    signIn();
    mockApi({
      'GET /api/events/f1': { body: { data: anEvent({ id: 'f1', category: 'theatre' }) } },
      'GET /api/events/f1/seats': {
        body: { data: { rows: [{ label: 'A', seats: 12 }], taken: [] } },
      },
    });
    renderApp('/events/f1');
    const hall = await screen.findByRole('group', { name: 'Seats' });
    expect(hall.className).toContain('max-w-[18rem]');
    expect(screen.getByText('Screen').parentElement!.className).toContain('max-w-[18rem]');
  });
});

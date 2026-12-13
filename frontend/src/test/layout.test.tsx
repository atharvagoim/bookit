import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, renderApp, signIn } from './utils';

const film = anEvent({ id: 'f1', category: 'theatre', name: 'Ramayana' });
const match = anEvent({ id: 'm1', category: 'sports', name: 'City Football Derby' });
const stand = { price: '500.00', capacity: 20, available: 20 };

async function openHall() {
  signIn();
  mockApi({
    'GET /api/events/f1': { body: { data: film } },
    'GET /api/events/f1/seats': {
      body: { data: { rows: [{ label: 'A', seats: 12 }], taken: [] } },
    },
  });
  const user = renderApp('/events/f1');
  const hall = await screen.findByRole('group', { name: 'Seats' });
  return { user, hall };
}

async function openGround(ground: 'cricket' | 'football', code: string) {
  signIn();
  mockApi({
    'GET /api/events/m1': { body: { data: match } },
    'GET /api/events/m1/stands': {
      body: { data: { ground, stands: [{ ...stand, code, name: `${code} Stand` }] } },
    },
  });
  renderApp('/events/m1');
  return screen.findByRole('img', { name: `Map of the ${ground} ground` });
}

describe('the cinema hall', () => {
  it('fits any width, with numbered seats and row letters on both sides', async () => {
    const { hall } = await openHall();
    const row = within(hall).getByRole('button', { name: 'Seat A7' }).parentElement!;
    // Columns share the width, so a phone needs no sideways scrolling.
    expect(row.style.gridTemplateColumns).toContain('repeat(6, minmax(0, 1fr))');
    expect(within(hall).getByRole('button', { name: 'Seat A7' })).toHaveTextContent('7');
    expect(within(hall).getAllByText('A')).toHaveLength(2);
    // The right-hand letter takes the last of the sixteen columns, not an extra one that would
    // be sized by each letter and push rows out of line.
    expect(within(hall).getAllByText('A')[1]!.style.gridColumn).toBe('16');
  });

  it('offers larger seats on a small screen', async () => {
    const { user, hall } = await openHall();
    const zoom = screen.getByRole('button', { name: 'Larger seats' });
    expect(zoom).toHaveAttribute('aria-pressed', 'false');
    expect(hall.className).not.toContain('min-w-[34rem]');
    await user.click(zoom);
    expect(zoom).toHaveAttribute('aria-pressed', 'true');
    expect(hall.className).toContain('min-w-[34rem]');
  });
});

describe('the grounds', () => {
  it('draws a cricket ground with its rope, creases and tiers of seating', async () => {
    const map = await openGround('cricket', 'PAV');
    for (const part of ['rope', 'crease', 'tier']) {
      expect(map.querySelector(`[data-part="${part}"]`), part).not.toBeNull();
    }
  });

  it('draws a football pitch with goals, corner arcs and mown stripes', async () => {
    const map = await openGround('football', 'MAIN');
    for (const part of ['goal', 'corner', 'stripe', 'tier']) {
      expect(map.querySelector(`[data-part="${part}"]`), part).not.toBeNull();
    }
  });

  it('puts the map before the stand list on a phone', async () => {
    await openGround('cricket', 'PAV');
    const ground = screen.getByRole('region', { name: 'Ground' });
    const stands = screen.getByRole('region', { name: 'Stands' });
    expect(ground.compareDocumentPosition(stands)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(stands.className).toContain('lg:col-start-1');
  });
});

describe('on a phone', () => {
  it('keeps the word Ask on its button, in white', async () => {
    mockApi({});
    renderApp('/');
    const button = screen.getByRole('button', { name: 'Ask the assistant' });
    expect(within(button).getByText('Ask').className).not.toContain('sr-only');
    expect(button.className).toContain('text-white');
    expect(button.className).not.toContain('text-brand');
  });

  it('lets the admin tabs scroll rather than widen the page', async () => {
    signIn('admin');
    mockApi({
      'GET /api/auth/me': {
        body: { data: { id: 'u1', name: 'A', email: 'a@b.test', role: 'admin' } },
      },
      'GET /api/admin/events': { body: { data: [], meta: { page: 1, limit: 20, total: 0 } } },
    });
    renderApp('/admin');
    const tabs = await screen.findByRole('navigation', { name: 'Admin sections' });
    expect(tabs.className).toContain('overflow-x-auto');
  });

  it('does not call an empty order free', async () => {
    await openHall();
    const total = screen.getByRole('status', { name: 'Total price' });
    expect(total.textContent).toBe(''); // no dash either
    expect(total).not.toHaveTextContent('Free');
  });

  it('leaves the summary to the bar under the hall', async () => {
    await openHall();
    const summary = screen.getByRole('heading', { name: 'Booking summary' }).parentElement!;
    expect(summary.className).toContain('hidden');
    expect(summary.className).toContain('lg:block');
  });

  it('fits the logo, city and account on one header row', async () => {
    signIn();
    mockApi({ 'GET /api/events': { body: { data: [], meta: { page: 1, limit: 12, total: 0 } } } });
    renderApp('/');
    const row = screen.getByRole('banner').firstElementChild!;
    expect(row.className).toContain('gap-x-2');
    expect(row.className).toContain('sm:gap-x-6');
  });

  it('puts “Browse all events” under the home heading when there is no room beside it', async () => {
    signIn();
    mockApi({
      'GET /api/events': { body: { data: [anEvent()], meta: { page: 1, limit: 12, total: 1 } } },
    });
    renderApp('/');
    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading.className).toContain('text-[clamp(1.05rem,4.6vw,1.5rem)]');
    expect(heading.parentElement!.className).toContain('flex-wrap');
  });

  it('puts a match’s poster beside its details, so the ground shows sooner', async () => {
    await openGround('cricket', 'PAV');
    const match = screen.getByRole('region', { name: 'Match' });
    expect(match.firstElementChild!.className).toContain('flex');
    expect(match.firstElementChild!.className).toContain('lg:block');
  });
});

describe('booking a film on a phone', () => {
  it('gives the seats the width: no right-hand letters and a slimmer panel', async () => {
    const { hall } = await openHall();
    const letters = within(hall).getAllByText('A');
    expect(letters[1]!.className).toContain('hidden');
    expect(letters[1]!.className).toContain('sm:block');
    expect(letters[1]!.parentElement!.className).toContain('[--end:0px]');
    expect(screen.getByRole('region', { name: 'Seat selection' }).className).toContain('p-2');
  });

  it('keeps the booking bar to one row, with room for a long list of seats', async () => {
    await openHall();
    const chosen = screen.getByRole('status', { name: 'Chosen seats' });
    expect(chosen.className).toContain('min-w-0');
    expect(chosen.parentElement!.className).toContain('max-sm:flex-nowrap');
    expect(chosen.parentElement!.className).not.toContain('max-sm:pr-16');
  });

  it('keeps Ask AI off the booking bar, but not off other pages', async () => {
    await openHall();
    expect(
      screen.getByRole('button', { name: 'Ask the assistant' }).parentElement!.className,
    ).toContain('max-sm:hidden');
  });

  it('still offers Ask AI on the events list', () => {
    signIn();
    mockApi({
      'GET /api/events/search': { body: { data: [], meta: { page: 1, limit: 12, total: 0 } } },
    });
    renderApp('/events');
    expect(
      screen.getByRole('button', { name: 'Ask the assistant' }).parentElement!.className,
    ).not.toContain('max-sm:hidden');
  });
});

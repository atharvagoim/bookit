import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

// Midday UTC on a Saturday, so the date is the same in any time zone.
const saturday = '2031-03-22T12:00:00.000Z';
const show = (overrides = {}) =>
  anEvent({
    id: 'e9',
    name: 'Sunburn Weekender',
    venue: 'Vagator, Goa',
    category: 'festival',
    ticketPrice: '2500.00',
    eventDate: saturday,
    totalSeats: 500,
    availableSeats: 400,
    ...overrides,
  });

async function cardFor(event: ReturnType<typeof show>) {
  signIn();
  mockApi({ 'GET /api/events/search': page([event]) });
  const user = renderApp('/events');
  const card = await screen.findByRole('article');
  return { card: within(card), user };
}

describe('poster cards', () => {
  it('shows the date, title, venue, category and price', async () => {
    const { card } = await cardFor(show());
    expect(card.getByText('Sat, 22 Mar')).toBeInTheDocument();
    expect(card.getByRole('heading', { name: 'Sunburn Weekender' })).toBeInTheDocument();
    expect(card.getByText('Vagator, Goa')).toBeInTheDocument();
    expect(card.getByText('Festival')).toBeInTheDocument();
    expect(card.getByText('From ₹2,500')).toHaveClass('text-moss');
  });

  it('says Free for a free event, and keeps paise when there are some', async () => {
    const { card } = await cardFor(show({ ticketPrice: '0.00' }));
    // "From Free" would read oddly, so a free event just says Free.
    expect(card.getByText('Free')).toHaveClass('text-moss');
  });

  it('keeps paise in a price that has them', async () => {
    const { card } = await cardFor(show({ ticketPrice: '450.50' }));
    expect(card.getByText('From ₹450.50')).toBeInTheDocument();
  });

  it('opens the event page from the card, with no Book button on it', async () => {
    const { card } = await cardFor(show());
    expect(card.getByRole('link', { name: 'Sunburn Weekender' })).toHaveAttribute(
      'href',
      '/events/e9',
    );
    expect(card.queryByRole('button')).not.toBeInTheDocument();
  });

  it.each([
    ['Sold out', { availableSeats: 0 }],
    ['Only 5 left', { availableSeats: 5 }],
    ['Started', { eventDate: '2020-01-01T12:00:00.000Z' }],
  ])('flags the poster "%s"', async (badge, overrides) => {
    const { card } = await cardFor(show(overrides));
    expect(card.getByText(badge)).toBeInTheDocument();
  });

  it('has no badge when there are plenty of seats', async () => {
    const { card } = await cardFor(show());
    expect(card.queryByText(/left|sold out|started/i)).not.toBeInTheDocument();
  });

  it('is how the home page lists events too', async () => {
    signIn();
    const events = Array.from({ length: 6 }, (_, i) => show({ id: `h${i}`, name: `Show ${i}` }));
    mockApi({ 'GET /api/events': page(events) });
    renderApp('/');
    await screen.findByRole('heading', { name: 'What’s happening across India?' });
    expect(screen.getAllByRole('article')).toHaveLength(6);
  });
});

describe('the date on a card', () => {
  it('sits under the poster, not on top of it', async () => {
    signIn();
    mockApi({ 'GET /api/events/search': page([anEvent()]) });
    renderApp('/events');
    const card = await screen.findByRole('article');
    const poster = card.querySelector('img, svg:not([data-icon])')!.parentElement!;
    const date = card.querySelector('[data-icon="calendar"]')!.parentElement!;
    expect(poster).not.toContainElement(date);
    expect(date.className).not.toMatch(/(^| )(absolute|bg-night)( |$)/);
  });
});

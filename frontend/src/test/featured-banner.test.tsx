import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const soldOut = anEvent({ id: 's1', name: 'Full House', availableSeats: 0 });
const pune = anEvent({ id: 'p1', name: 'Pune Jazz', venue: 'Blue Room, Pune' });
const goa = anEvent({ id: 'g1', name: 'Goa Sunset', venue: 'Beach, Goa', ticketPrice: '999.00' });

async function home(events = [soldOut, goa, pune]) {
  signIn();
  mockApi({
    'GET /api/events': page(events),
    'GET /api/banners': { body: { data: [] } },
    'GET /api/events/g1': { body: { data: goa } },
  });
  const user = renderApp('/');
  await screen.findByRole('heading', { name: 'What’s happening across India?' });
  const banner = () => screen.queryByRole('region', { name: 'Featured event' });
  if (events.some((e) => e.availableSeats > 0)) {
    await screen.findByRole('region', { name: 'Featured event' });
  }
  return { user, banner };
}

describe('the wide banner on the home page', () => {
  it('shows the soonest event with seats, above the category buttons', async () => {
    const { banner } = await home();
    const link = within(banner()!).getByRole('link', { name: /Goa Sunset/ });
    expect(link).toHaveAttribute('href', '/events/g1');
    expect(link).toHaveTextContent('Beach, Goa');
    expect(link).toHaveTextContent('From ₹999');
    expect(link).toHaveTextContent('Book now');
    const categories = screen.getByRole('navigation', { name: 'Categories' });
    expect(banner()!.compareDocumentPosition(categories)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('is 16:9 at every width', async () => {
    const { banner } = await home();
    const link = within(banner()!).getByRole('link');
    expect(link.className).toContain('aspect-video');
    expect(link.className).not.toMatch(/(^| )(sm:|lg:)?h-(44|60|72)( |$)/);
  });

  it('takes you straight to the event', async () => {
    const { user, banner } = await home();
    await user.click(within(banner()!).getByRole('link'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Goa Sunset' })).toBeVisible();
  });

  it('prefers an event in your city', async () => {
    localStorage.setItem('bookit.city', 'Pune');
    const { banner } = await home();
    expect(within(banner()!).getByRole('link')).toHaveAttribute('href', '/events/p1');
  });

  it('is left out when nothing can be booked', async () => {
    const { banner } = await home([soldOut]);
    expect(banner()).not.toBeInTheDocument();
  });
});

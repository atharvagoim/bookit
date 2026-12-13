import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, renderApp, signIn } from './utils';

async function open(category: 'theatre' | 'sports' | 'concert') {
  signIn();
  mockApi({
    'GET /api/events/e1': {
      body: { data: anEvent({ category, name: 'City Football Derby' }) },
    },
    'GET /api/events/e1/seats': { body: { data: { rows: [], taken: [] } } },
    'GET /api/events/e1/stands': { body: { data: { ground: 'football', stands: [] } } },
  });
  renderApp('/events/e1');
  return screen.findByRole('list', { name: 'Booking steps' });
}

describe('the top of a booking page', () => {
  it.each([
    ['theatre', 'Select your seats'],
    ['sports', 'Choose your stand'],
    ['concert', 'Book tickets'],
  ] as const)('names what to do and where you are, for %s', async (category, title) => {
    const steps = await open(category);
    const header = steps.closest('[data-booking-header]') as HTMLElement;
    expect(within(header).getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/events');
    expect(within(header).getByText(title)).toBeInTheDocument();
    const [first, second, third] = within(steps).getAllByRole('listitem');
    expect(first).toHaveAttribute('aria-current', 'step');
    expect(second).toHaveTextContent('Payment');
    expect(third).toHaveTextContent('Ticket');
    // A purple band, with no rule under it.
    expect(header.className).toContain('bg-[#7a2ff0]');
    expect(header.className).toContain('text-white');
    expect(header.className).not.toContain('border-b');
    // Edge to edge, hard against the top of the page.
    for (const part of ['w-screen', 'mx-[calc(50%-50vw)]']) {
      expect(header.className).toContain(part);
    }
    expect(header.className).not.toContain('rounded');
    // The page has no padding to climb over.
    expect(header.className).not.toContain('-mt-');
    expect(screen.getByRole('main').className).not.toMatch(/(^| )p[ty]-/);
    // Kept to a readable width rather than spread across the screen.
    expect(header.parentElement!.className).toContain('max-w-5xl');
  });
});

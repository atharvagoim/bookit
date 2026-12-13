import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { aBooking, anEvent, anOverview, mockApi, page, renderApp, signIn } from './utils';

const OVERVIEW = 'GET /api/admin/overview';

async function open(path = '/admin', routes: Parameters<typeof mockApi>[0] = {}) {
  signIn('admin');
  const calls = mockApi({
    [OVERVIEW]: anOverview(),
    'GET /api/admin/events': page([anEvent()]),
    'GET /api/admin/bookings': page([
      aBooking({ customer: { name: 'Priya Shah', email: 'p@example.test' } }),
      aBooking({ id: 'b2', status: 'cancelled' }),
    ]),
    ...routes,
  });
  const user = renderApp(path);
  await screen.findByRole('heading', { level: 1 });
  return { user, calls };
}

describe('the admin portal', () => {
  it('has a side bar to every section, marking the one shown, and a way back to the site', async () => {
    const { user } = await open();
    const nav = within(screen.getByRole('navigation', { name: 'Admin sections' }));
    const sections = [
      ['Overview', '/admin'],
      ['Events', '/admin/events'],
      ['Bookings', '/admin/bookings'],
      ['Banners', '/admin/banners'],
      ['Analytics', '/admin/analytics'],
      ['Insights', '/admin/insights'],
    ];
    expect(nav.getAllByRole('link').map((l) => [l.textContent, l.getAttribute('href')])).toEqual(
      sections,
    );
    expect(nav.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    await user.click(nav.getByRole('link', { name: 'Events' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Events' })).toBeInTheDocument();
    expect(nav.getByRole('link', { name: 'Overview' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'View site' })).toHaveAttribute('href', '/');
  });

  it('stands apart from the shop: no footer, search or Ask me', async () => {
    await open();
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ask me' })).not.toBeInTheDocument();
  });
});

describe('the overview', () => {
  it('shows each figure with how it compares, good or bad in words as well as colour', async () => {
    await open();
    const card = (name: string) => within(screen.getByRole('group', { name }));
    await screen.findByRole('group', { name: 'Revenue' });
    expect(card('Revenue').getByText('₹12,000')).toBeInTheDocument();
    expect(card('Revenue').getByText('Up 50%')).toBeInTheDocument();
    expect(card('Bookings').getByText('Down 20%')).toBeInTheDocument();
    expect(card('Tickets sold').getByText('No change')).toBeInTheDocument();
    // From nothing there is no percentage to give.
    expect(card('Cancellations').getByText('None before')).toBeInTheDocument();
  });

  it('draws the days, reads them out one at a time, and offers them as a table', async () => {
    const { user } = await open();
    const chart = await screen.findByRole('group', { name: /Revenue by day/ });
    fireEvent.focus(chart);
    expect(screen.getByRole('status', { name: 'Chosen day' })).toHaveTextContent('₹5,000');
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(screen.getByRole('status', { name: 'Chosen day' })).toHaveTextContent('₹2,000');

    await user.click(screen.getByRole('button', { name: 'Show as table' }));
    expect(
      within(screen.getByRole('table', { name: 'Revenue by day' })).getAllByRole('row'),
    ).toHaveLength(8);
  });

  it('asks again for the period picked', async () => {
    const { user, calls } = await open();
    expect(calls.at(-1)!.path).toBe('/api/admin/overview?days=30');
    const week = await screen.findByRole('button', { name: '7 days' });
    await user.click(week);
    expect(calls.at(-1)!.path).toBe('/api/admin/overview?days=7');
    expect(screen.getByRole('button', { name: '7 days' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('leads on to the events that earn and those that need seats', async () => {
    await open();
    const top = within(await screen.findByRole('region', { name: 'Top events' }));
    expect(top.getByRole('link', { name: 'Jazz Night' })).toHaveAttribute(
      'href',
      '/admin/events/e1/edit',
    );
    const full = within(screen.getByRole('region', { name: 'Nearly full' }));
    expect(full.getByText('4 seats left')).toBeInTheDocument();
    expect(full.getByRole('link', { name: 'Laugh Lab' })).toHaveAttribute(
      'href',
      '/admin/events?q=COM-1',
    );
    expect(screen.getByRole('link', { name: 'Write a summary' })).toHaveAttribute(
      'href',
      '/admin/insights',
    );
  });

  it('explains itself before the first booking', async () => {
    await open('/admin', { [OVERVIEW]: anOverview({ topEvents: [], nearlyFull: [] }) });
    expect(await screen.findByText('Nothing has sold in this period yet.')).toBeInTheDocument();
    expect(screen.getByText('No upcoming event is close to full.')).toBeInTheDocument();
  });
});

describe('the sections', () => {
  it('opens the events on a search passed in the address', async () => {
    const { calls } = await open('/admin/events?q=COM-1');
    expect(await screen.findByRole('searchbox', { name: 'Search inventory' })).toHaveValue('COM-1');
    expect(calls.at(-1)!.path).toBe('/api/admin/events?page=1&limit=20&q=COM-1');
  });

  it('marks bookings with a status badge and lines the numbers up', async () => {
    await open('/admin/bookings');
    const badge = await screen.findByText('cancelled');
    expect(badge.className).toContain('rounded-full');
    expect(screen.getAllByRole('cell', { name: '₹500.00' })[0]!.className).toContain(
      'tabular-nums',
    );
  });

  it('offers questions to start from on Analytics', async () => {
    const { user, calls } = await open('/admin/analytics', {
      'POST /api/admin/ai/analytics': {
        body: {
          data: { title: 'T', columns: [], rows: [], query: { intent: 'revenue_total' } },
        },
      },
    });
    await user.click(screen.getByRole('button', { name: 'Which events earned the most?' }));
    expect(calls.at(-1)!.body).toEqual({ question: 'Which events earned the most?' });
  });
});

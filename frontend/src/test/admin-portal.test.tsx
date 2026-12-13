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

  const chart = async (name: string) => within(await screen.findByRole('region', { name }));
  const read = (list: ReturnType<typeof within>) =>
    list.getAllByRole('listitem').map((item: HTMLElement) => item.textContent);

  it('splits revenue by category and by city, each bar to scale and written out', async () => {
    await open();
    const categories = await chart('Revenue by category');
    expect(read(categories)).toEqual(['Movies36 tickets₹9,000', 'Comedy24 tickets₹3,000']);
    const widths = categories
      .getAllByRole('listitem')
      .map((item: HTMLElement) => item.querySelector<HTMLElement>('[style]')!.style.width);
    expect(widths[0]).toBe('100%');
    expect(parseFloat(widths[1]!)).toBeCloseTo(33.33, 1);
    expect(read(await chart('Revenue by city'))).toEqual([
      'Mumbai40 tickets₹8,000',
      'Pune20 tickets₹4,000',
    ]);
  });

  it('shows which days people book on, and how full the coming events are', async () => {
    await open();
    expect(read(await chart('When people book'))).toEqual([
      '2Mon',
      '1Tue',
      '0Wed',
      '4Thu',
      '9Fri',
      '6Sat',
      '2Sun',
    ]);
    expect(read(await chart('How full upcoming events are'))).toEqual([
      '120–24%',
      '525–49%',
      '350–74%',
      '275–100%',
    ]);
  });

  it('draws a small trend in each figure card', async () => {
    await open();
    for (const name of ['Bookings', 'Tickets sold', 'Cancellations']) {
      const card = await screen.findByRole('group', { name });
      expect(card.querySelector('[data-sparkline]'), name).not.toBeNull();
    }
  });

  it('lists the latest bookings, with a way to all of them', async () => {
    await open();
    const latest = await chart('Latest bookings');
    expect(latest.getAllByRole('listitem')[0]).toHaveTextContent(/Jazz Night.*2 tickets.*₹500/);
    expect(latest.getByText('Cancelled')).toBeInTheDocument();
    expect(latest.getByRole('link', { name: 'See all' })).toHaveAttribute(
      'href',
      '/admin/bookings',
    );
  });

  it('says so where a chart has nothing to draw', async () => {
    await open('/admin', {
      [OVERVIEW]: anOverview({
        categories: [],
        cities: [],
        weekdays: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, bookings: 0 })),
        filling: [0, 0, 0, 0],
        latest: [],
      }),
    });
    expect((await chart('Revenue by city')).getByText('No sales in this period.')).toBeVisible();
    expect((await chart('When people book')).getByText('No sales in this period.')).toBeVisible();
    expect(
      (await chart('How full upcoming events are')).getByText('No upcoming events.'),
    ).toBeVisible();
    expect((await chart('Latest bookings')).getByText('No bookings yet.')).toBeVisible();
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

import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const insights = 'POST /api/admin/ai/insights';
const result = (title: string, rows: Record<string, string | number>[]) => ({
  title,
  columns: Object.keys(rows[0] ?? { value: 0 }).map((key) => ({ key, label: key })),
  rows,
});
const comparison = (
  title: string,
  current: Record<string, string | number>[],
  previous = current,
) => ({
  current: result(title, current),
  previous: result(title, previous),
});
const answer = {
  period: {
    days: 30,
    from: '2027-02-16',
    to: '2027-03-17',
    previousFrom: '2027-01-17',
    previousTo: '2027-02-15',
  },
  figures: {
    revenue: comparison('Total revenue', [{ revenue: '2900.00' }], [{ revenue: '1000.00' }]),
    cancellations: comparison('Cancellations', [{ cancelled: 1 }]),
    categories: comparison('Revenue by category', [{ category: 'concert' }]),
    topEvents: comparison('Top events', [{ name: 'Grand Gala' }]),
    occupancy: result('Occupancy', [{ name: 'Grand Gala' }]),
  },
  insight: {
    summary: 'Revenue grew strongly on the previous period.',
    highlights: ['Grand Gala led sales'],
    concerns: ['One booking was cancelled'],
  },
};

async function openPage() {
  signIn('admin');
  const user = renderApp('/admin/insights');
  return { user, button: await screen.findByRole('button', { name: 'Generate insights' }) };
}

describe('admin insights page', () => {
  it('is a tab of the admin area', async () => {
    signIn('admin');
    mockApi({ 'GET /api/admin/events': page([anEvent()]) });
    const user = renderApp('/admin');
    await user.click(await screen.findByRole('link', { name: 'Insights' }));
    expect(await screen.findByRole('button', { name: 'Generate insights' })).toBeInTheDocument();
  });

  it('keeps customers out', async () => {
    signIn('customer');
    mockApi({
      'GET /api/auth/me': {
        body: { data: { id: 'u1', name: 'Test', email: 't@example.test', role: 'customer' } },
      },
    });
    renderApp('/admin/insights');
    expect(
      await screen.findByRole('heading', { name: 'Admin access required' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Generate insights' })).not.toBeInTheDocument();
  });

  it('shows the summary, highlights, concerns and the period', async () => {
    const calls = mockApi({ [insights]: { body: { data: answer } } });
    const { user, button } = await openPage();
    await user.click(button);

    expect(await screen.findByText(answer.insight.summary)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Highlights' })).toBeInTheDocument();
    expect(screen.getByText('Grand Gala led sales')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Needs attention' })).toBeInTheDocument();
    expect(screen.getByText('One booking was cancelled')).toBeInTheDocument();
    expect(screen.getByText(/2027-02-16 to 2027-03-17/)).toBeInTheDocument();
    expect(calls[0]!.body).toEqual({ days: 30 });
  });

  it('shows the figures the summary was based on, current and previous', async () => {
    mockApi({ [insights]: { body: { data: answer } } });
    const { user, button } = await openPage();
    await user.click(button);

    const current = await screen.findByRole('table', { name: 'Total revenue (current period)' });
    expect(within(current).getByRole('cell', { name: '2900.00' })).toBeInTheDocument();
    const previous = screen.getByRole('table', { name: 'Total revenue (previous period)' });
    expect(within(previous).getByRole('cell', { name: '1000.00' })).toBeInTheDocument();
  });

  it('asks for the period the admin picked', async () => {
    const calls = mockApi({ [insights]: { body: { data: answer } } });
    const { user, button } = await openPage();
    await user.selectOptions(screen.getByLabelText('Period'), '7');
    await user.click(button);
    await screen.findByText(answer.insight.summary);
    expect(calls[0]!.body).toEqual({ days: 7 });
  });

  it('leaves out empty highlight and concern sections', async () => {
    mockApi({
      [insights]: {
        body: {
          data: {
            ...answer,
            insight: { summary: 'No bookings yet.', highlights: [], concerns: [] },
          },
        },
      },
    });
    const { user, button } = await openPage();
    await user.click(button);
    expect(await screen.findByText('No bookings yet.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Highlights' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Needs attention' })).not.toBeInTheDocument();
  });

  it('shows the server message when the AI is unavailable', async () => {
    mockApi({
      [insights]: {
        status: 503,
        body: { error: { code: 'AI_NOT_CONFIGURED', message: 'AI features are not set up' } },
      },
    });
    const { user, button } = await openPage();
    await user.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('AI features are not set up');
  });

  it('shows the AI’s text as plain text, never as HTML', async () => {
    mockApi({
      [insights]: {
        body: {
          data: {
            ...answer,
            insight: { ...answer.insight, summary: '<img src=x onerror=alert(1)> done' },
          },
        },
      },
    });
    const { user, button } = await openPage();
    await user.click(button);
    expect(await screen.findByText('<img src=x onerror=alert(1)> done')).toBeInTheDocument();
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });
});

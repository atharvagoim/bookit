import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const analytics = 'POST /api/admin/ai/analytics';
const answer = {
  title: 'Top events by revenue',
  query: { intent: 'top_events_by_revenue', from: '2027-03-01', to: '2027-03-31', limit: 1 },
  columns: [
    { key: 'name', label: 'Event' },
    { key: 'revenue', label: 'Revenue (₹)' },
    { key: 'tickets', label: 'Tickets' },
  ],
  rows: [{ name: 'Grand Gala', revenue: '2700.00', tickets: 3 }],
};

async function openPage() {
  signIn('admin');
  const user = renderApp('/admin/analytics');
  return { user, field: await screen.findByLabelText('Ask about your business') };
}

describe('admin analytics page', () => {
  it('is a tab of the admin area', async () => {
    signIn('admin');
    mockApi({ 'GET /api/admin/events': page([anEvent()]) });
    const user = renderApp('/admin');
    await user.click(await screen.findByRole('link', { name: 'Analytics' }));
    expect(await screen.findByLabelText('Ask about your business')).toBeInTheDocument();
  });

  it('keeps customers out', async () => {
    signIn('customer');
    mockApi({
      'GET /api/auth/me': {
        body: { data: { id: 'u1', name: 'Test', email: 't@example.test', role: 'customer' } },
      },
    });
    renderApp('/admin/analytics');
    expect(
      await screen.findByRole('heading', { name: 'Admin access required' }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Ask about your business')).not.toBeInTheDocument();
  });

  it('shows the figures in a table with the report that was used', async () => {
    const calls = mockApi({ [analytics]: { body: { data: answer } } });
    const { user, field } = await openPage();
    await user.type(field, 'which event earned the most in March?');
    await user.click(screen.getByRole('button', { name: 'Ask' }));

    const table = await screen.findByRole('table', { name: 'Top events by revenue' });
    expect(within(table).getByRole('columnheader', { name: 'Revenue (₹)' })).toBeInTheDocument();
    expect(within(table).getByRole('cell', { name: 'Grand Gala' })).toBeInTheDocument();
    expect(within(table).getByRole('cell', { name: '2700.00' })).toBeInTheDocument();
    expect(screen.getByText(/top events by revenue/i, { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText(/2027-03-01 to 2027-03-31/)).toBeInTheDocument();
    expect(calls[0]!.body).toEqual({ question: 'which event earned the most in March?' });
  });

  it('says so when there is no data for the period', async () => {
    mockApi({
      [analytics]: { body: { data: { ...answer, query: { intent: 'cancellations' }, rows: [] } } },
    });
    const { user, field } = await openPage();
    await user.type(field, 'cancellations in 2030');
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText(/no data for that question/i)).toBeInTheDocument();
  });

  it('shows the server’s guidance when the question is not supported', async () => {
    mockApi({
      [analytics]: {
        status: 422,
        body: {
          error: {
            code: 'ANALYTICS_UNSUPPORTED',
            message: 'I can only answer questions about revenue',
          },
        },
      },
    });
    const { user, field } = await openPage();
    await user.type(field, 'what is the weather');
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'I can only answer questions about revenue',
    );
    expect(screen.getByLabelText('Ask about your business')).toHaveValue('what is the weather');
  });

  it('asks for a question first and makes no request', async () => {
    const calls = mockApi({});
    const { user } = await openPage();
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/type a question/i);
    expect(calls).toHaveLength(0);
  });

  it('shows values as plain text, never as HTML', async () => {
    mockApi({
      [analytics]: {
        body: {
          data: {
            ...answer,
            rows: [{ name: '<img src=x onerror=alert(1)>', revenue: '1.00', tickets: 1 }],
          },
        },
      },
    });
    const { user, field } = await openPage();
    await user.type(field, 'top events');
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });
});

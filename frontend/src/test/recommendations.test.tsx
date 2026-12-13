import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const recommend = 'POST /api/recommendations';
const data = {
  recommendations: [
    {
      event: anEvent({ id: 'e7', name: 'Rock Night', ticketPrice: '300.00' }),
      reason: 'You often book concerts',
    },
    {
      event: anEvent({ id: 'e8', name: 'Stand-up Special', eventCode: 'COM-1' }),
      reason: 'Good value at your usual price',
    },
  ],
  basedOn: { categories: [{ category: 'concert', bookings: 2 }], averagePrice: '300.00' },
};

async function openPage() {
  signIn();
  const user = renderApp('/recommendations');
  return { user, button: await screen.findByRole('button', { name: 'Recommend events' }) };
}

describe('recommendations page', () => {
  it('is reached from the footer, not the account menu', async () => {
    signIn();
    mockApi({ 'GET /api/events/search': page([anEvent()]) });
    const user = renderApp('/events');
    await user.click(await screen.findByRole('button', { name: 'Account menu' }));
    const menu = within(screen.getByRole('banner'));
    expect(menu.queryByRole('link', { name: 'For you' })).not.toBeInTheDocument();
    await user.click(
      within(screen.getByRole('contentinfo')).getByRole('link', { name: 'For you' }),
    );
    expect(await screen.findByRole('heading', { name: 'Recommended for you' })).toBeInTheDocument();
  });

  it('sends visitors who are signed out to sign in', async () => {
    renderApp('/recommendations');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('lists each recommendation with its reason and a link to the event', async () => {
    const calls = mockApi({ [recommend]: { body: { data } } });
    const { user, button } = await openPage();
    await user.click(button);

    expect(await screen.findByText('Rock Night')).toBeInTheDocument();
    expect(screen.getByText('You often book concerts')).toBeInTheDocument();
    expect(screen.getByText('Good value at your usual price')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Rock Night/ })).toHaveAttribute('href', '/events/e7');
    expect(calls[0]!.body).toEqual({});
  });

  it('says what the suggestions were based on', async () => {
    mockApi({ [recommend]: { body: { data } } });
    const { user, button } = await openPage();
    await user.click(button);
    expect(await screen.findByText(/based on your bookings/i)).toHaveTextContent(/concert/);
  });

  it('sends the budget and notes when given', async () => {
    const calls = mockApi({ [recommend]: { body: { data } } });
    const { user, button } = await openPage();
    await user.type(screen.getByLabelText('Budget per ticket (₹)'), '500');
    await user.type(screen.getByLabelText('Anything we should know?'), 'I like jazz');
    await user.click(button);
    await screen.findByText('Rock Night');
    expect(calls[0]!.body).toEqual({ budget: 500, notes: 'I like jazz' });
  });

  it.each(['abc', '-5', '0'])('rejects the budget %j without a request', async (value) => {
    const calls = mockApi({});
    const { user, button } = await openPage();
    await user.type(screen.getByLabelText('Budget per ticket (₹)'), value);
    await user.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent(/budget/i);
    expect(calls).toHaveLength(0);
  });

  it('shows the server’s message when there is nothing to recommend', async () => {
    mockApi({
      [recommend]: {
        body: {
          data: {
            recommendations: [],
            basedOn: { categories: [], averagePrice: null },
            message: 'There are no upcoming events to recommend right now.',
          },
        },
      },
    });
    const { user, button } = await openPage();
    await user.click(button);
    expect(await screen.findByText(/no upcoming events to recommend/i)).toBeInTheDocument();
  });

  it('shows the server message when the AI is unavailable', async () => {
    mockApi({
      [recommend]: {
        status: 503,
        body: { error: { code: 'AI_NOT_CONFIGURED', message: 'AI features are not set up' } },
      },
    });
    const { user, button } = await openPage();
    await user.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('AI features are not set up');
  });

  it('shows reasons as plain text, never as HTML', async () => {
    mockApi({
      [recommend]: {
        body: {
          data: {
            ...data,
            recommendations: [
              { ...data.recommendations[0]!, reason: '<img src=x onerror=alert(1)> nice' },
            ],
          },
        },
      },
    });
    const { user, button } = await openPage();
    await user.click(button);
    expect(await screen.findByText('<img src=x onerror=alert(1)> nice')).toBeInTheDocument();
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });
});

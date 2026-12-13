import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockApi, page, anEvent, renderApp, signIn } from './utils';

const ask = 'POST /api/assistant/ask';

describe('help page', () => {
  it('is reachable from the navigation for signed-in users', async () => {
    signIn();
    mockApi({ 'GET /api/events/search': page([anEvent()]) });
    const user = renderApp('/events');
    await user.click(await screen.findByRole('button', { name: 'Account menu' }));
    await user.click(within(screen.getByRole('banner')).getByRole('link', { name: 'Help' }));
    expect(await screen.findByRole('heading', { name: 'Help' })).toBeInTheDocument();
  });

  it('sends visitors who are signed out to sign in', async () => {
    renderApp('/support');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('shows the answer to a question', async () => {
    signIn();
    const calls = mockApi({
      [ask]: {
        body: {
          data: {
            answer: 'You can cancel it any time.',
            events: [],
            total: 0,
            filters: null,
            sources: [],
          },
        },
      },
    });
    const user = renderApp('/support');
    await user.type(await screen.findByLabelText('Your question'), 'Can I cancel?');
    await user.click(screen.getByRole('button', { name: 'Ask' }));

    expect(await screen.findByText('You can cancel it any time.')).toBeInTheDocument();
    expect(calls[0]!.body).toEqual({ question: 'Can I cancel?', history: [] });
  });

  it('shows the answer as plain text, never as HTML', async () => {
    signIn();
    mockApi({
      [ask]: {
        body: {
          data: {
            answer: '<img src=x onerror=alert(1)> hello',
            events: [],
            total: 0,
            filters: null,
            sources: [],
          },
        },
      },
    });
    const user = renderApp('/support');
    await user.type(await screen.findByLabelText('Your question'), 'Hi there');
    await user.click(screen.getByRole('button', { name: 'Ask' }));

    expect(await screen.findByText('<img src=x onerror=alert(1)> hello')).toBeInTheDocument();
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });

  it('points to My bookings for cancelling, without an introduction in the chat', async () => {
    signIn();
    mockApi({});
    renderApp('/support');
    await screen.findByRole('heading', { name: 'Help' });
    const content = within(screen.getByRole('main'));
    expect(content.getByRole('link', { name: 'My bookings' })).toBeInTheDocument();
    expect(content.queryByText(/I can find events/i)).not.toBeInTheDocument();
  });

  it('asks for a question first and makes no request', async () => {
    signIn();
    const calls = mockApi({});
    const user = renderApp('/support');
    await user.click(await screen.findByRole('button', { name: 'Ask' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/type a question/i);
    expect(calls).toHaveLength(0);
  });

  it('shows the server message and keeps the question when AI fails', async () => {
    signIn();
    mockApi({
      [ask]: {
        status: 503,
        body: { error: { code: 'AI_NOT_CONFIGURED', message: 'AI features are not set up' } },
      },
    });
    const user = renderApp('/support');
    await user.type(await screen.findByLabelText('Your question'), 'Can I cancel?');
    await user.click(screen.getByRole('button', { name: 'Ask' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('AI features are not set up');
    expect(screen.getByLabelText('Your question')).toHaveValue('Can I cancel?');
  });
});

describe('the help centre layout', () => {
  async function help() {
    signIn();
    mockApi({});
    renderApp('/support');
    await screen.findByRole('heading', { name: 'Help' });
    return within(screen.getByRole('main'));
  }

  it('offers your bookings and the policies, without a browse card', async () => {
    const main = await help();
    for (const [name, to] of [
      ['My bookings', '/bookings'],
      ['Policies', '/policies'],
    ]) {
      expect(main.getByRole('link', { name })).toHaveAttribute('href', to);
    }
    expect(main.queryByRole('link', { name: 'Browse events' })).not.toBeInTheDocument();
  });

  it('lays the assistant out as a clear form', async () => {
    const main = await help();
    expect(main.getByRole('heading', { name: 'Ask a question' })).toBeInTheDocument();
    expect(main.getByText('Common questions')).toBeInTheDocument();
    expect(main.getByText('Your question').className).not.toContain('sr-only');
    const ask = main.getByRole('button', { name: 'Ask' });
    expect(ask.className).toContain('btn-primary');
    expect(ask.className).not.toContain('w-full');
    expect(main.getByText(/AI-generated and can be wrong/)).toBeInTheDocument();
  });
});

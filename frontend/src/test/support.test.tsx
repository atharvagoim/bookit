import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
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
    await user.click(screen.getByRole('button', { name: 'Send' }));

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
    await user.click(screen.getByRole('button', { name: 'Send' }));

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
    await user.click(await screen.findByRole('button', { name: 'Send' }));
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
    await user.click(screen.getByRole('button', { name: 'Send' }));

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

  it('is a chat window that greets you, with ready-made questions by subject', async () => {
    const main = await help();
    const chat = within(main.getByRole('region', { name: 'Bookit assistant' }));
    expect(chat.getByRole('log', { name: 'Conversation' })).toHaveTextContent(
      /^Hi .*how can we help/,
    );
    for (const [subject, question] of [
      ['Bookings', 'Can I cancel my booking?'],
      ['Find events', 'Comedy shows this month'],
      ['Payments and privacy', 'How do refunds work?'],
    ]) {
      const group = within(chat.getByRole('group', { name: subject }));
      expect(group.getByRole('button', { name: question })).toBeInTheDocument();
    }
    expect(
      chat.getByRole('button', { name: 'Send' }).querySelector('[data-icon="send"]'),
    ).not.toBeNull();
    expect(chat.getByText(/AI-generated and can be wrong/)).toBeInTheDocument();
  });

  it('shows your question and typing dots at once, then the answer, and can start again', async () => {
    signIn();
    let answer = (_: Response) => {};
    vi.stubGlobal('fetch', () => new Promise<Response>((done) => (answer = done)));
    const user = renderApp('/support');
    await user.click(await screen.findByRole('button', { name: 'How do refunds work?' }));
    const log = within(screen.getByRole('log'));
    expect(log.getByText('How do refunds work?')).toBeInTheDocument();
    expect(log.getByRole('status', { name: 'Typing' })).toBeInTheDocument();

    const data = { answer: 'To your card.', events: [], total: 0, filters: null, sources: [] };
    answer(new Response(JSON.stringify({ data })));
    expect(await log.findByText('To your card.')).toBeInTheDocument();
    expect(log.queryByRole('status', { name: 'Typing' })).not.toBeInTheDocument();
    // Follow-ups stay one tap away.
    expect(
      within(screen.getByRole('group', { name: 'More questions' })).getAllByRole('button').length,
    ).toBeGreaterThan(2);

    await user.click(screen.getByRole('button', { name: 'New chat' }));
    expect(screen.queryByText('To your card.')).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Bookings' })).toBeInTheDocument();
  });

  it('drops an answer that arrives after a new chat was started', async () => {
    signIn();
    let answer = (_: Response) => {};
    vi.stubGlobal('fetch', () => new Promise<Response>((done) => (answer = done)));
    const user = renderApp('/support');
    await user.click(await screen.findByRole('button', { name: 'How do refunds work?' }));
    await user.click(screen.getByRole('button', { name: 'New chat' }));
    const data = { answer: 'Too late.', events: [], total: 0, filters: null, sources: [] };
    answer(new Response(JSON.stringify({ data })));
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(screen.queryByText('Too late.')).not.toBeInTheDocument();
  });
});

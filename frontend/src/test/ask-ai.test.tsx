import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const ask = 'POST /api/assistant/ask';
const events = { 'GET /api/events/search': page([anEvent()]) };
const launcher = () => screen.getByRole('button', { name: 'Ask the assistant' });

async function open(routes: Parameters<typeof mockApi>[0] = {}) {
  signIn();
  const calls = mockApi({ ...events, ...routes });
  const user = renderApp('/events');
  await screen.findByText('Jazz Night');
  await user.click(launcher());
  const panel = within(screen.getByRole('dialog', { name: 'Ask' }));
  return { calls, user, panel };
}

describe('floating Ask AI button', () => {
  it('sits in the bottom right corner with a glass look, closed at first', async () => {
    signIn();
    mockApi(events);
    renderApp('/events');
    await screen.findByText('Jazz Night');
    const button = launcher();
    expect(button.parentElement!.className).toMatch(
      /fixed.*right-.*bottom-|fixed.*bottom-.*right-/,
    );
    expect(button.className).toContain('liquid-glass');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('has a question mark and its label, on glass, with no orb or chevron', async () => {
    signIn();
    mockApi(events);
    renderApp('/events');
    await screen.findByText('Jazz Night');
    const button = launcher();
    expect(button.className).toContain('liquid-glass');
    expect(button.className).toContain('text-white');
    expect(button.querySelectorAll('svg')).toHaveLength(1);
    expect(button.querySelector('svg')).toHaveAttribute('data-icon', 'help');
    expect(button.querySelector('[data-part]')).toBeNull();
  });

  it('opens a panel ready for typing and shows the answer as plain text', async () => {
    const { calls, user, panel } = await open({
      [ask]: {
        body: {
          data: {
            answer: '<b>Yes</b>, you can cancel.',
            events: [],
            total: 0,
            filters: null,
            sources: [],
          },
        },
      },
    });
    const box = panel.getByRole('textbox', { name: 'Ask Bookit' });
    expect(box).toHaveFocus();
    await user.type(box, 'Can I cancel?');
    await user.click(panel.getByRole('button', { name: 'Send' }));

    expect(await panel.findByText('<b>Yes</b>, you can cancel.')).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/api/assistant/ask')!.body).toEqual({
      question: 'Can I cancel?',
      history: [],
    });
  });

  it('asks for a question first and makes no request', async () => {
    const { calls, user, panel } = await open();
    await user.click(panel.getByRole('button', { name: 'Send' }));
    expect(panel.getByRole('alert')).toHaveTextContent(/type a question/i);
    expect(calls.some((c) => c.path === '/api/assistant/ask')).toBe(false);
  });

  it('shows the server message when the assistant is unavailable', async () => {
    const { user, panel } = await open({
      [ask]: {
        status: 503,
        body: { error: { code: 'AI_NOT_CONFIGURED', message: 'AI features are not set up' } },
      },
    });
    await user.type(panel.getByRole('textbox'), 'Hello');
    await user.click(panel.getByRole('button', { name: 'Send' }));
    expect(await panel.findByRole('alert')).toHaveTextContent('AI features are not set up');
  });

  it('closes with its Close button and with Escape, returning focus', async () => {
    const { user, panel } = await open();
    await user.click(panel.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(launcher());
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(launcher()).toHaveFocus();
  });

  it('takes visitors who are not signed in to sign in', async () => {
    const calls = mockApi({});
    const user = renderApp('/');
    await user.click(launcher());
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it.each(['/support', '/login', '/register'])('stays out of the way on %s', async (path) => {
    if (path === '/support') signIn();
    mockApi({});
    renderApp(path);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: 'Ask the assistant' })).not.toBeInTheDocument();
  });
});

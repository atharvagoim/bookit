import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const ask = 'POST /api/assistant/ask';
const events = { 'GET /api/events/search': page([anEvent()]) };
const reply = (data: object) => ({
  body: { data: { answer: 'Sure.', events: [], total: 0, filters: null, sources: [], ...data } },
});
const comedy = anEvent({ id: 'c9', name: 'Open Mic Night', venue: 'The Habitat, Mumbai' });

async function open(routes: Parameters<typeof mockApi>[0] = {}) {
  signIn();
  const calls = mockApi({ ...events, ...routes });
  const user = renderApp('/events');
  await screen.findByText('Jazz Night');
  await user.click(screen.getByRole('button', { name: 'Ask the assistant' }));
  const panel = () => within(screen.getByRole('dialog', { name: 'Ask' }));
  const say = async (text: string) => {
    await user.type(panel().getByRole('textbox', { name: 'Ask Bookit' }), text);
    await user.click(panel().getByRole('button', { name: 'Send' }));
  };
  const asked = () => calls.filter((c) => c.path === '/api/assistant/ask').map((c) => c.body);
  return { user, panel, say, asked };
}

describe('the assistant chat', () => {
  it('opens on the starting questions, with no introduction above them', async () => {
    const { panel } = await open();
    expect(panel().getByRole('button', { name: 'Events under ₹500' })).toBeInTheDocument();
    expect(panel().queryByText(/I can find events/i)).not.toBeInTheDocument();
    expect(panel().queryByText(/cannot change or cancel/i)).not.toBeInTheDocument();
  });

  it('has a glass Send button, like the Ask AI button', async () => {
    const { panel } = await open();
    const send = panel().getByRole('button', { name: 'Send' });
    expect(send.className).toContain('backdrop-blur');
    expect(send.className).toContain('bg-linear-to-br');
    expect(send.className).not.toMatch(/(^| )bg-brand( |$)/);
  });

  it('has no drag handle on the question box', async () => {
    const { panel } = await open();
    expect(panel().getByRole('textbox', { name: 'Ask Bookit' }).className).toContain('resize-none');
  });

  it('offers starting questions and asks the one picked', async () => {
    const { user, panel, asked } = await open({ [ask]: reply({ answer: 'Yes, you can.' }) });
    await user.click(panel().getByRole('button', { name: 'Can I cancel my booking?' }));
    expect(await panel().findByText('Yes, you can.')).toBeInTheDocument();
    expect(asked()).toEqual([{ question: 'Can I cancel my booking?', history: [] }]);
  });

  it('shows matching events as links, with a way to see them all', async () => {
    const { panel, say } = await open({
      [ask]: reply({
        events: [comedy],
        total: 9,
        filters: { category: 'comedy', venue: 'Mumbai' },
      }),
    });
    await say('comedy in Mumbai');
    expect(await panel().findByRole('link', { name: /Open Mic Night/ })).toHaveAttribute(
      'href',
      '/events/c9',
    );
    expect(panel().getByRole('link', { name: 'See all 9 results' })).toHaveAttribute(
      'href',
      '/events?category=comedy&venue=Mumbai',
    );
  });

  it('names the policies an answer came from, linked', async () => {
    const source = {
      slug: 'cancellation-and-refunds',
      title: 'Cancellation and refund policy',
      section: 'Cancelling a booking',
    };
    const { panel, say } = await open({ [ask]: reply({ sources: [source] }) });
    await say('cancel?');
    expect(
      await panel().findByRole('link', {
        name: 'Cancellation and refund policy: Cancelling a booking',
      }),
    ).toHaveAttribute('href', '/policies/cancellation-and-refunds');
  });

  it('remembers the conversation and sends it with a follow-up', async () => {
    const { panel, say, asked } = await open({ [ask]: reply({ answer: 'Two shows.' }) });
    await say('comedy shows');
    await panel().findByText('Two shows.');
    expect(panel().getByRole('textbox')).toHaveValue('');
    await say('only in Pune');
    expect(await panel().findAllByText('Two shows.')).toHaveLength(2);
    expect(asked()[1]).toEqual({
      question: 'only in Pune',
      history: [
        { role: 'user', text: 'comedy shows' },
        { role: 'assistant', text: 'Two shows.' },
      ],
    });
  });

  it('keeps the chat when the panel is closed and reopened', async () => {
    const { user, panel, say } = await open({ [ask]: reply({ answer: 'Two shows.' }) });
    await say('comedy shows');
    await panel().findByText('Two shows.');
    await user.click(panel().getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Ask the assistant' }));
    expect(panel().getByText('Two shows.')).toBeInTheDocument();
  });

  it('survives a browser whose scrollIntoView returns a promise', async () => {
    const scroll = vi.fn(() => Promise.resolve());
    Element.prototype.scrollIntoView = scroll;
    try {
      const { panel, say } = await open({ [ask]: reply({ answer: 'Two shows.' }) });
      await say('comedy shows');
      expect(await panel().findByText('Two shows.')).toBeInTheDocument();
      expect(scroll).toHaveBeenCalled();
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });
});

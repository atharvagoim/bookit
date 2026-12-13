import { act, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockApi, renderApp, signIn } from './utils';

afterEach(() => vi.useRealTimers());
const search = () => screen.getByRole('searchbox', { name: 'Search events' });
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe('the search box on the home page', () => {
  it('types out things to look for, one after another', () => {
    vi.useFakeTimers();
    mockApi({});
    renderApp('/');
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      wait(60);
      seen.add(search().getAttribute('placeholder')!);
    }
    // Letter by letter, and more than one suggestion.
    expect(seen).toContain('Search for s');
    expect(seen).toContain('Search for stand-up comedy');
    expect(seen).toContain('Search for a cricket match');
  });

  it('stays still on other pages, and for those who ask for less motion', () => {
    vi.useFakeTimers();
    mockApi({});
    renderApp('/nowhere');
    wait(5000);
    expect(search()).toHaveAttribute('placeholder', 'Search events by name');
  });

  it('stays still at home too when less motion is asked for', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    mockApi({});
    renderApp('/');
    wait(5000);
    expect(search()).toHaveAttribute('placeholder', 'Search events by name');
  });
});

describe('placeholders', () => {
  it('show an example in every box when signing up', () => {
    mockApi({});
    renderApp('/register');
    for (const [label, hint] of [
      ['Full name', 'e.g. Priya Shah'],
      ['Email', 'you@example.com'],
      ['Password', 'At least 8 characters'],
      ['Age', 'e.g. 27'],
    ]) {
      expect(screen.getByLabelText(label!)).toHaveAttribute('placeholder', hint);
    }
  });

  it('help on the account page', async () => {
    signIn();
    mockApi({});
    const user = renderApp('/account');
    const main = within(await screen.findByRole('main'));
    await user.click(main.getByRole('button', { name: 'Password' }));
    expect(main.getByLabelText('Current password')).toHaveAttribute(
      'placeholder',
      'Your password now',
    );
    expect(main.getByLabelText('New password')).toHaveAttribute(
      'placeholder',
      'At least 8 characters',
    );
  });
});

describe.each(['/login', '/register'])('the words on %s', (path) => {
  it('are never underlined', () => {
    mockApi({});
    renderApp(path);
    for (const link of within(screen.getByRole('main')).getAllByRole('link')) {
      expect(link.className, link.textContent!).not.toContain('underline');
    }
  });
});

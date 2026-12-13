import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockApi, renderApp } from './utils';

function open(path: string) {
  mockApi({});
  renderApp(path);
  return within(screen.getByRole('main'));
}

describe.each([
  ['/login', 'Sign in', 'Create an account', '/register'],
  ['/register', 'Create your account', 'Sign in', '/login'],
])('the %s page', (path, title, other, to) => {
  it('is a page of its own, with the logo, tagline and stage photo', () => {
    const main = open(path);
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ask the assistant' })).not.toBeInTheDocument();
    expect(main.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(main.getAllByRole('link', { name: 'Bookit home' })[0]).toHaveAttribute('href', '/');
    expect(main.getAllByText('Find it, book it, be there.').length).toBeGreaterThan(0);
    expect(document.querySelector('img[src="/auth/stage.jpg"]')).not.toBeNull();
    expect(existsSync(resolve(__dirname, '../../public/auth/stage.jpg'))).toBe(true);
    expect(main.getByRole('link', { name: other })).toHaveAttribute('href', to);
  });

  it('is one card on a phone, with the second panel only where there is room', () => {
    open(path);
    const panel = document.querySelector('[data-auth-showcase]')!;
    expect(panel.className).toContain('hidden');
    expect(panel.className).toContain('lg:flex');
  });
});

describe('creating an account', () => {
  it('links the terms and the privacy policy', () => {
    const main = open('/register');
    expect(main.getByRole('link', { name: 'Terms of use' })).toHaveAttribute(
      'href',
      '/policies/terms-of-use',
    );
    expect(main.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
      'href',
      '/policies/privacy',
    );
  });
});

describe('the card is the screen', () => {
  it.each(['/login', '/register'])('fills it, with nothing around it, on %s', (path) => {
    open(path);
    const card = document.querySelector('[data-auth-card]')!;
    expect(card.className).toContain('min-h-dvh');
    expect(card.className).toContain('w-full');
    expect(card.className).not.toMatch(/rounded|max-w-|border|(^| )(sm:)?p-\d/);
    // The photograph lies behind both halves, so the form over it can be seen through.
    const photo = document.querySelector('img[src="/auth/stage.jpg"]')!;
    expect(photo.parentElement).toBe(card);
    expect(card.querySelector('section')!.className).toMatch(/bg-\[#101018\]\/\d+/);
    expect(card.querySelector('section')!.className).toContain('backdrop-blur');
  });

  it.each(['/login', '/register'])('shows one logo at any width, on %s', (path) => {
    open(path);
    const [small, large] = screen.getAllByRole('link', { name: 'Bookit home' });
    // The small one on phones, the large one where the second panel is.
    expect(small!.parentElement!.closest('[class*="lg:hidden"]')).not.toBeNull();
    expect(large!.closest('[data-auth-showcase]')).not.toBeNull();
  });
});

describe.each(['/login', '/register'])('the form on %s', (path) => {
  it('links every policy, and says what using it means', () => {
    const main = open(path);
    const legal = within(main.getByRole('navigation', { name: 'Legal' }));
    for (const [name, slug] of [
      ['Terms of use', 'terms-of-use'],
      ['Privacy policy', 'privacy'],
      ['Booking policy', 'booking'],
      ['Refunds', 'cancellation-and-refunds'],
    ]) {
      expect(legal.getByRole('link', { name })).toHaveAttribute('href', `/policies/${slug}`);
    }
    // Signing up asks for a tick; signing in only says so.
    if (path === '/register') {
      expect(
        main.getByRole('checkbox', { name: 'I agree to the policies below' }),
      ).not.toBeChecked();
    } else {
      expect(main.getByText(/you agree to the policies below/)).toBeInTheDocument();
    }
    expect(main.getByText(`© ${new Date().getFullYear()} Bookit`)).toBeInTheDocument();
  });

  it('marks its boxes with icons, and can show the password', async () => {
    const user = userEvent.setup();
    const main = open(path);
    const password = main.getByLabelText('Password');
    expect(password.parentElement!.querySelector('[data-icon="lock"]')).not.toBeNull();
    expect(
      main.getByLabelText('Email').parentElement!.querySelector('[data-icon="mail"]'),
    ).not.toBeNull();

    expect(password).toHaveAttribute('type', 'password');
    await user.click(main.getByRole('button', { name: 'Show characters' }));
    expect(password).toHaveAttribute('type', 'text');
    await user.click(main.getByRole('button', { name: 'Hide characters' }));
    expect(password).toHaveAttribute('type', 'password');
  });
});

describe('the form panel', () => {
  it('has a curved edge against the photograph', () => {
    open('/login');
    expect(document.querySelector('[data-auth-card] section')!.className).toContain(
      'lg:rounded-r-[2.5rem]',
    );
  });
});

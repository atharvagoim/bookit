import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { menuPanel } from '../features/header/useDropdown';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8');

describe('movement', () => {
  it('brings pages and cards in, and lifts a card pointed at', async () => {
    signIn();
    mockApi({ 'GET /api/events/search': page([anEvent()]) });
    renderApp('/events');
    const card = await screen.findByRole('article');
    expect(card.className).toContain('lift');
    expect(card.closest('ul')!.className).toContain('stagger');
    expect(within(screen.getByRole('main')).getByRole('article').closest('.page-enter')).not.toBe(
      null,
    );
  });

  it('is defined in the stylesheet, and switched off for those who ask for less', () => {
    for (const name of ['fade-up', 'pop-in', 'slide-up']) {
      expect(css).toContain(`@keyframes ${name}`);
    }
    expect(css).toMatch(/prefers-reduced-motion: reduce\)[\s\S]*animation: none !important/);
  });
});

describe('a selected box', () => {
  it('is outlined in purple, on dark surfaces too', () => {
    expect(css).toMatch(
      /input:focus-visible,[\s\S]*?textarea:focus-visible[\s\S]*?outline: 2px solid var\(--color-brand\)/,
    );
    expect(css).toContain('.dark-surface input:focus-visible');
  });
});

describe('the header menus', () => {
  it('follow the theme instead of staying white', () => {
    expect(menuPanel).toContain('bg-card');
    expect(menuPanel).not.toContain('bg-white');
  });
});

describe('the search box in the top bar', () => {
  it('is ringed once, in purple, round the whole pill', () => {
    mockApi({});
    renderApp('/');
    const box = screen.getByRole('searchbox', { name: 'Search events' });
    expect(box).toHaveAttribute('data-bare');
    expect(box.parentElement!.className).toContain('focus-within:ring-brand');
    expect(css).toMatch(/input\[data-bare\]:focus-visible \{\s*outline: none;/);
  });
});

describe('the Ask button’s glass', () => {
  it('has no colour in it, in either theme', () => {
    const rules = [...css.matchAll(/\.liquid-glass(?:::before)? \{[^}]*\}/g)].map((m) => m[0]);
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.join()).not.toMatch(/--color-brand|#[0-9a-f]{6}/i);
    expect(rules.join()).toContain('backdrop-filter: blur');
  });
});

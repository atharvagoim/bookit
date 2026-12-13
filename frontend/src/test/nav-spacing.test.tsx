import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockApi, renderApp } from './utils';

describe('top bar spacing', () => {
  it('keeps the arrow with “Events”, so every item in the bar is evenly spaced', () => {
    mockApi({});
    renderApp('/');
    const bar = screen.getByRole('navigation', { name: 'Browse' });
    const events = within(bar).getByRole('link', { name: 'Events' });
    const arrow = within(bar).getByRole('button', { name: 'Browse categories' });

    // Events and its arrow are one item; the bar's own gap separates the items.
    const item = events.parentElement!;
    expect(item.parentElement).toBe(bar);
    expect(item).toContainElement(arrow);
    expect(bar.children).toHaveLength(4);
    expect(bar.className).toContain('gap-x-6');
    // The arrow's own padding is cancelled on the outer side instead of pulling it leftwards.
    expect(arrow.parentElement!.className).toContain('-mr-1.5');
    expect(arrow.parentElement!.className).not.toContain('-ml-5');
  });

  it('is centred on a phone, and starts beside the logo on wider screens', () => {
    mockApi({});
    renderApp('/');
    const bar = screen.getByRole('navigation', { name: 'Browse' });
    expect(bar.className).toContain('justify-center');
    expect(bar.className).toContain('md:justify-start');
  });
});

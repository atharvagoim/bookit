import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { photoFor } from '../lib/photos';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const events = ['First Night', 'Second Night', 'Third Night', 'Fourth Night'].map((name, i) =>
  anEvent({ id: `b${i}`, eventCode: `B-${i}`, name }),
);

async function banner(list = events) {
  signIn();
  mockApi({ 'GET /api/events': page(list) });
  const user = renderApp('/');
  const region = await screen.findByRole('region', { name: 'Featured events' });
  return { user, view: within(region), region };
}
const title = (view: Awaited<ReturnType<typeof banner>>['view']) =>
  view.getByRole('heading', { level: 2 }).textContent;

describe('home page banner', () => {
  it('features the next event with its photo, details and booking', async () => {
    const { view, region } = await banner();
    expect(title(view)).toBe('First Night');
    expect(region.querySelector('img')).toHaveAttribute('src', photoFor('B-0', 'concert').src);
    expect(view.getByRole('button', { name: 'Book First Night' })).toBeEnabled();
    expect(view.getByRole('link', { name: 'See details' })).toHaveAttribute('href', '/events/b0');
  });

  it('steps through the first three events and wraps round', async () => {
    const { user, view } = await banner();
    const next = () => user.click(view.getByRole('button', { name: 'Next slide' }));
    await next();
    expect(title(view)).toBe('Second Night');
    await next();
    expect(title(view)).toBe('Third Night');
    await next();
    expect(title(view)).toBe('First Night');
    await user.click(view.getByRole('button', { name: 'Previous slide' }));
    expect(title(view)).toBe('Third Night');
  });

  it('jumps to a slide from its dot and marks the current one', async () => {
    const { user, view } = await banner();
    const second = view.getByRole('button', { name: 'Show slide 2' });
    await user.click(second);
    expect(title(view)).toBe('Second Night');
    expect(second).toHaveAttribute('aria-current', 'true');
  });

  it('has no arrows when there is only one event', async () => {
    const { view } = await banner(events.slice(0, 1));
    expect(view.queryByRole('button', { name: 'Next slide' })).not.toBeInTheDocument();
  });

  it('books the event on the slide being shown', async () => {
    const { user, view } = await banner();
    await user.click(view.getByRole('button', { name: 'Next slide' }));
    await user.click(view.getByRole('button', { name: 'Book Second Night' }));
    expect(screen.getByRole('dialog', { name: 'Second Night' })).toBeInTheDocument();
  });
});

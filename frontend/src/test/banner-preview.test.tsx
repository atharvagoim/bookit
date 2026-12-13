import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const shows = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'].map((name, i) =>
  anEvent({ id: `s${i}`, name: `Show ${name}` }),
);
const chosen = shows.slice(0, 3).map((event, i) => ({ id: `b${i}`, image: null, event }));

async function home(banners = chosen) {
  signIn();
  mockApi({
    'GET /api/events': page(shows),
    'GET /api/banners': { body: { data: banners } },
  });
  renderApp('/');
  return within(await screen.findByRole('region', { name: 'Featured event' }));
}
const preview = (side: 'previous' | 'next') =>
  document.querySelector<HTMLElement>(`[data-preview="${side}"]`)!;

describe('the banner with its neighbours', () => {
  it('shows part of the previous and next ones, on laptops and wider only', async () => {
    const banner = await home();
    for (const side of ['previous', 'next'] as const) {
      expect(preview(side).className).toContain('invisible');
      expect(preview(side).className).toContain('lg:visible');
      // Only a glimpse: not something to tab to or to have read out.
      expect(preview(side)).toHaveAttribute('aria-hidden', 'true');
      expect(preview(side)).toHaveAttribute('inert');
    }
    expect(preview('previous').textContent).toContain('Show Three');
    expect(preview('next').textContent).toContain('Show Two');
    // Narrowed, so the neighbours show on each side.
    expect(preview('next').parentElement!.className).toContain('lg:w-[52%]');
    expect(banner.getByRole('link')).toHaveAttribute('href', '/events/s0');

    fireEvent.click(banner.getByRole('button', { name: 'Show banner 2' }));
    expect(preview('previous').textContent).toContain('Show One');
    expect(preview('next').textContent).toContain('Show Three');
  });

  it('slides them along rather than swapping one for another', async () => {
    const banner = await home();
    const coming = preview('next');
    const from = coming.style.transform;
    expect(coming.className).toContain('transition-[transform,opacity,visibility]');

    fireEvent.click(banner.getByRole('button', { name: 'Show banner 2' }));
    // The very same slide has travelled to the middle, and the one before it to the side.
    expect(coming).not.toHaveAttribute('aria-hidden');
    expect(coming.style.transform).not.toBe(from);
    expect(preview('previous').textContent).toContain('Show One');
  });

  it('draws the neighbours smaller than the one in the middle', async () => {
    await home();
    // Inside the same transform as the shift, so the shift is not shrunk with it.
    expect(preview('previous').style.transform).toMatch(/translateX\(.*\) scale\(0\.82\)/);
    expect(preview('next').style.transform).toMatch(/translateX\(.*\) scale\(0\.82\)/);
    expect(preview('previous').className).toContain('origin-right');
    expect(preview('next').className).toContain('origin-left');
  });

  it('leaves some room under the top bar', async () => {
    await home();
    const region = screen.getByRole('region', { name: 'Featured event' });
    expect(region.className).not.toContain('-mt-');
    expect(screen.getByRole('main').className).toMatch(/(^| )pt-4( |$)/);
  });

  it('runs the whole width of the page, without making it scroll sideways', async () => {
    await home();
    const region = screen.getByRole('region', { name: 'Featured event' });
    // Out of the page's centred column, edge to edge.
    expect(region.className).toContain('w-screen');
    expect(region.className).toContain('mx-[calc(50%-50vw)]');
    expect(screen.getByRole('main').parentElement!.className).toContain('overflow-x-clip');
  });

  it('has a margin and curved corners on phones', async () => {
    const banner = await home();
    expect(banner.getByRole('link').className).toMatch(/(^| )rounded-2xl( |$)/);
    const frame = document.querySelector('[data-banner-frame]')!;
    expect(frame.className).toContain('mx-4');
    expect(frame.className).toContain('lg:mx-auto');
  });

  it('turns to a neighbour when it is clicked', async () => {
    const banner = await home();
    fireEvent.click(preview('next').parentElement!.querySelector('[data-turn="next"]')!);
    expect(banner.getByRole('link')).toHaveAttribute('href', '/events/s1');
  });

  it('has a dot for every banner', async () => {
    const banner = await home();
    expect(banner.getAllByRole('button', { name: /^Show banner / })).toHaveLength(3);
  });

  it('turns through up to five coming events when an admin has chosen none', async () => {
    const banner = await home([]);
    expect(banner.getAllByRole('button', { name: /^Show banner / })).toHaveLength(5);
    expect(banner.getByRole('link')).toHaveAttribute('href', '/events/s0');
  });

  it('is just the one, with no previews, when there is only one', async () => {
    const banner = await home([chosen[0]!]);
    expect(banner.queryByRole('button', { name: /banner/i })).not.toBeInTheDocument();
    expect(document.querySelector('[data-preview]')).toBeNull();
  });
});

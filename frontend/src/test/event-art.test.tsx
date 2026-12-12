import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EventArt } from '../features/events/EventArt';
import { CATEGORIES } from '../lib/types';

/** A spread of realistic and awkward seeds: codes, names, empty and very long text. */
const seeds = [
  ...Array.from({ length: 400 }, (_, i) => `EV-${i}-${(i * 2654435761) % 99991}`),
  'CON-MONSOON',
  'FST-SUNBURN',
  'SPT-DERBY-KOLKATA',
  'welcome-concert',
  '',
  'x'.repeat(500),
  'Ünïcödé ✓',
];

function numbersIn(svg: SVGElement, attribute: string) {
  return [...svg.querySelectorAll(`[${attribute}]`)].map((el) =>
    Number(el.getAttribute(attribute)),
  );
}

describe('EventArt', () => {
  it('never draws a rectangle with a negative or invalid height or width', () => {
    for (const seed of seeds) {
      const { container, unmount } = render(<EventArt seed={seed} category="concert" />);
      const svg = container.querySelector('svg')!;
      for (const value of [...numbersIn(svg, 'height'), ...numbersIn(svg, 'width')]) {
        expect(Number.isFinite(value), `seed ${JSON.stringify(seed)}`).toBe(true);
        expect(value, `seed ${JSON.stringify(seed)}`).toBeGreaterThanOrEqual(0);
      }
      unmount();
    }
  });

  it('never draws a circle with a negative or invalid radius', () => {
    for (const seed of seeds) {
      const { container, unmount } = render(<EventArt seed={seed} category="festival" />);
      for (const value of numbersIn(container.querySelector('svg')!, 'r')) {
        expect(Number.isFinite(value), `seed ${JSON.stringify(seed)}`).toBe(true);
        expect(value, `seed ${JSON.stringify(seed)}`).toBeGreaterThan(0);
      }
      unmount();
    }
  });

  it('keeps every shape centre finite for every category', () => {
    for (const category of CATEGORIES) {
      for (const seed of seeds.slice(0, 40)) {
        const { container, unmount } = render(<EventArt seed={seed} category={category} />);
        const svg = container.querySelector('svg')!;
        for (const value of [...numbersIn(svg, 'cx'), ...numbersIn(svg, 'cy')]) {
          expect(Number.isFinite(value)).toBe(true);
        }
        unmount();
      }
    }
  });

  it('draws the same art for the same seed', () => {
    const first = render(<EventArt seed="CON-MONSOON" category="concert" />).container.innerHTML;
    const second = render(<EventArt seed="CON-MONSOON" category="concert" />).container.innerHTML;
    expect(second).toBe(first);
  });

  it('stays hidden from screen readers', () => {
    const { container } = render(<EventArt seed="a" category="sports" />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('EventArt poster shape', () => {
  it('has its own tall layout, so shapes are not cropped out of a wide drawing', () => {
    const { container } = render(
      <EventArt seed="CON-MONSOON" category="concert" shape="portrait" />,
    );
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('viewBox')).toBe('0 0 200 300');
    // The main circle sits wholly inside the poster.
    const main = svg.querySelector('circle')!;
    const [cx, cy, r] = ['cx', 'cy', 'r'].map((a) => Number(main.getAttribute(a)));
    expect(cx! - r!).toBeGreaterThanOrEqual(-r! / 2);
    expect(cy! + r!).toBeLessThanOrEqual(300);
  });

  it('keeps valid sizes for every seed in the tall layout', () => {
    for (const seed of seeds) {
      const { container, unmount } = render(
        <EventArt seed={seed} category="sports" shape="portrait" />,
      );
      const svg = container.querySelector('svg')!;
      for (const value of [...numbersIn(svg, 'height'), ...numbersIn(svg, 'r')]) {
        expect(value).toBeGreaterThan(0);
      }
      unmount();
    }
  });
});

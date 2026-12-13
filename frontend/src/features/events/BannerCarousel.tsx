import { useEffect, useState } from 'react';
import type { EventDetails } from '../../lib/types';
import { BannerSlide } from './BannerSlide';

const EVERY_MS = 5000;

export interface Slide {
  id: string;
  image: string | null;
  event: EventDetails;
}

/**
 * Banners one at a time, with a glimpse of the ones either side where there is room. Stays put
 * while pointed at or focused.
 */
export function BannerCarousel({ banners }: { banners: Slide[] }) {
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const count = banners.length;
  const many = count > 1;
  // A banner may have been removed since the last one was shown.
  const at = index % count;
  const banner = banners[at]!;
  const step = (by: number) => setIndex((at + by + count) % count);

  useEffect(() => {
    // People who ask for less motion move through them by hand.
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!many || held || still) return;
    const timer = setInterval(() => setIndex((now) => (now + 1) % count), EVERY_MS);
    return () => clearInterval(timer);
  }, [many, held, count, index]);

  const arrow =
    'absolute top-1/2 grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/45 text-xl text-white backdrop-blur hover:bg-black/70 sm:size-11';

  /** Part of a neighbour: looked at, or clicked to turn to it. Keyboards use the arrows. */
  const glimpse = (side: 'previous' | 'next', by: number) => {
    const neighbour = banners[(at + by + count) % count]!;
    const place = side === 'previous' ? 'right-full mr-3' : 'left-full ml-3';
    return (
      <>
        <div
          data-preview={side}
          aria-hidden="true"
          inert
          className={`absolute top-0 hidden w-full opacity-60 lg:block ${place}`}
        >
          <BannerSlide event={neighbour.event} image={neighbour.image} />
        </div>
        {/* Over the glimpse, which is inert and so cannot be clicked itself. */}
        <div
          data-turn={side}
          aria-hidden="true"
          onClick={() => step(by)}
          className={`absolute top-0 hidden h-full w-full cursor-pointer lg:block ${place}`}
        />
      </>
    );
  };

  return (
    <section
      aria-label="Featured event"
      aria-roledescription={many ? 'carousel' : undefined}
      // The whole width of the page, out of its centred column and up to the top bar.
      className="mx-[calc(50%-50vw)] -mt-6 mb-6 w-screen"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div className={many ? 'overflow-hidden' : undefined}>
        {/* Just over half the page, with the neighbours running to its edges. */}
        <div className="relative mx-auto lg:w-[52%]">
          {many && glimpse('previous', -1)}
          {/* Keyed, so each new banner slides in. */}
          <div key={banner.id} className="banner-slide">
            <BannerSlide event={banner.event} image={banner.image} />
          </div>
          {many && glimpse('next', 1)}
          {many && (
            <>
              <button
                type="button"
                aria-label="Previous banner"
                onClick={() => step(-1)}
                className={`${arrow} left-2 sm:left-3`}
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Next banner"
                onClick={() => step(1)}
                className={`${arrow} right-2 sm:right-3`}
              >
                ›
              </button>
            </>
          )}
        </div>
      </div>
      {many && (
        <div className="mt-2 flex justify-center gap-1">
          {banners.map((b, i) => (
            <button
              key={b.id}
              type="button"
              aria-label={`Show banner ${i + 1}`}
              aria-current={i === at ? 'true' : undefined}
              onClick={() => setIndex(i)}
              className="group grid size-7 cursor-pointer place-items-center"
            >
              <span
                className={`h-2 rounded-full transition-all ${i === at ? 'bg-brand w-5' : 'group-hover:bg-ink/40 bg-ink/20 w-2'}`}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

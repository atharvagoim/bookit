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
  // How far along the track we are. It only ever counts on, so going round never rewinds.
  const [turn, setTurn] = useState(0);
  const [held, setHeld] = useState(false);
  const count = banners.length;
  const many = count > 1;
  const wrap = (n: number) => ((n % count) + count) % count;
  // A banner may have been removed since the last one was shown.
  const at = wrap(turn);
  const step = (by: number) => setTurn((now) => now + by);
  /** To a chosen banner, whichever way round is shorter. */
  const show = (i: number) => {
    const ahead = wrap(i - at);
    step(ahead > count / 2 ? ahead - count : ahead);
  };

  useEffect(() => {
    // People who ask for less motion move through them by hand.
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!many || held || still) return;
    const timer = setInterval(() => setTurn((now) => now + 1), EVERY_MS);
    return () => clearInterval(timer);
  }, [many, held, count, turn]);

  const arrow =
    'absolute top-1/2 grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/45 text-xl text-white backdrop-blur hover:bg-black/70 sm:size-11';

  /** Where a neighbour shows: looked at, or clicked to turn to it. Keyboards use the arrows. */
  const turner = (side: 'previous' | 'next', by: number) => (
    <div
      data-turn={side}
      aria-hidden="true"
      onClick={() => step(by)}
      className={`absolute top-0 hidden h-full w-full cursor-pointer lg:block ${
        side === 'previous' ? 'right-full mr-3' : 'left-full ml-3'
      }`}
    />
  );

  return (
    <section
      aria-label="Featured event"
      aria-roledescription={many ? 'carousel' : undefined}
      // The whole width of the page, out of its centred column, just below the top bar.
      className="mx-[calc(50%-50vw)] -mt-2 mb-6 w-screen"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div className={many ? 'overflow-hidden' : undefined}>
        {/* Just over half the page, with the neighbours running to its edges. */}
        <div className="relative mx-auto grid lg:w-[52%]">
          {/* Stacked in one cell and moved sideways. Keyed by place on the track, so a slide
              keeps its element, and glides, as it moves from one side to the middle and on. */}
          {(many ? [-2, -1, 0, 1, 2] : [0]).map((away) => {
            const place = turn + away;
            const { event, image } = banners[wrap(place)]!;
            return (
              <div
                key={place}
                data-preview={away === -1 ? 'previous' : away === 1 ? 'next' : undefined}
                aria-hidden={away !== 0 || undefined}
                inert={away !== 0}
                style={{ transform: `translateX(calc(${away * 100}% + ${away * 0.75}rem))` }}
                className={`col-start-1 row-start-1 min-w-0 transition-[transform,opacity,visibility] duration-700 ease-in-out ${
                  away === 0 ? '' : 'invisible opacity-60 lg:visible'
                }`}
              >
                <BannerSlide event={event} image={image} />
              </div>
            );
          })}
          {many && turner('previous', -1)}
          {many && turner('next', 1)}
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
              onClick={() => show(i)}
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

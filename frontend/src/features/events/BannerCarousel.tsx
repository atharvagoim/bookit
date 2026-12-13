import { useEffect, useState } from 'react';
import type { Banner } from '../../lib/types';
import { BannerSlide } from './BannerSlide';

const EVERY_MS = 5000;

/** The admin's banners, one at a time. Stays put while pointed at or focused. */
export function BannerCarousel({ banners }: { banners: Banner[] }) {
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const many = banners.length > 1;
  // A banner may have been removed since the last one was shown.
  const at = index % banners.length;
  const banner = banners[at]!;
  const step = (by: number) => setIndex((at + by + banners.length) % banners.length);

  useEffect(() => {
    // People who ask for less motion move through them by hand.
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!many || held || still) return;
    const timer = setInterval(() => setIndex((now) => (now + 1) % banners.length), EVERY_MS);
    return () => clearInterval(timer);
  }, [many, held, banners.length, index]);

  const arrow =
    'absolute top-1/2 grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/45 text-xl text-white backdrop-blur hover:bg-black/70 sm:size-11';

  return (
    <section
      aria-label="Featured event"
      aria-roledescription={many ? 'carousel' : undefined}
      className="mb-6"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div className="relative">
        {/* Keyed, so each new banner slides in. */}
        <div key={banner.id} className="banner-slide">
          <BannerSlide event={banner.event} image={banner.image} />
        </div>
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

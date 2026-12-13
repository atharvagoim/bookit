import { useState } from 'react';
import { apiUrl } from '../../api/client';
import { imageFor } from '../../lib/artwork';
import type { Category } from '../../lib/types';
import { EventArt } from './EventArt';

/** The event's poster or photo; the drawn art stands in if the picture cannot load. */
export function EventImage({
  seed,
  name,
  category,
  className,
  shape = 'portrait',
  cover: uploaded,
}: {
  seed: string;
  /** Helps pick artwork, for example which sport. */
  name?: string;
  category: Category;
  className: string;
  shape?: 'wide' | 'portrait';
  /** The event's uploaded cover, which wins over the built-in artwork. */
  cover?: string | null;
}) {
  const [failed, setFailed] = useState(false);
  // Posters and photos come in several shapes; every cover is shown as 2:3.
  const cover = `aspect-[2/3] ${className}`;
  if (failed) {
    return <EventArt seed={seed} category={category} shape={shape} className={cover} />;
  }
  return (
    <img
      src={uploaded ? apiUrl(uploaded) : imageFor(seed, category, name)}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className={`object-cover ${cover}`}
    />
  );
}

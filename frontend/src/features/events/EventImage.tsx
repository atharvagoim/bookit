import { useState } from 'react';
import { imageFor } from '../../lib/artwork';
import type { Category } from '../../lib/types';
import { EventArt } from './EventArt';

/** A category photo for the event; the drawn art stands in if the picture cannot load. */
export function EventImage({
  seed,
  name,
  category,
  className,
  shape = 'wide',
}: {
  seed: string;
  /** Helps pick artwork, for example which sport. */
  name?: string;
  category: Category;
  className: string;
  shape?: 'wide' | 'portrait';
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <EventArt seed={seed} category={category} shape={shape} className={className} />;
  }
  return (
    <img
      src={imageFor(seed, category, shape, name)}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}

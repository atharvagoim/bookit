import { useState } from 'react';
import { photoFor } from '../../lib/photos';
import type { Category } from '../../lib/types';
import { EventArt } from './EventArt';

/** A category photo for the event; the drawn art stands in if the picture cannot load. */
export function EventImage({
  seed,
  category,
  className,
  shape = 'wide',
}: {
  seed: string;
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
      src={photoFor(seed, category).src}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}

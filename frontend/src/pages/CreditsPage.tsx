import { PHOTOS } from '../lib/photos';

/** The licences of these photos ask for their authors to be named. */
export function CreditsPage() {
  return (
    <section className="mx-auto max-w-3xl">
      <h1 className="mb-2 text-4xl">Photo credits</h1>
      <p className="text-muted mb-6">
        Photos come from Wikimedia Commons and have been resized. They illustrate a kind of event
        and do not show the listed events themselves.
      </p>
      <ul className="space-y-3">
        {PHOTOS.map((photo) => (
          <li key={photo.src} className="panel flex gap-4 p-3">
            <img
              src={photo.src}
              alt=""
              loading="lazy"
              className="h-16 w-24 rounded-lg object-cover"
            />
            <div className="min-w-0 text-sm">
              <p className="truncate font-semibold">{photo.title}</p>
              <p className="text-muted">
                {photo.author} ·{' '}
                {photo.licenceUrl ? (
                  <a href={photo.licenceUrl} className="underline" rel="noreferrer">
                    {photo.licence}
                  </a>
                ) : (
                  photo.licence
                )}
              </p>
              <a href={photo.source} className="underline" rel="noreferrer">
                Source
              </a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

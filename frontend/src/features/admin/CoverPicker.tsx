import { useId, useState } from 'react';
import { apiUrl } from '../../api/client';
import { Notice } from '../../components/states';
import { loadPicture, type Picture } from '../../lib/crop-image';
import { CropDialog } from './CropDialog';

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
/** For the original: only the cropped piece, far smaller, is uploaded. */
const MAX_BYTES = 15 * 1024 * 1024;

/** Choose, change or remove an event's cover. What happens to the choice is up to the caller. */
export function CoverPicker({
  cover,
  current,
  chosen,
  busy,
  error,
  onPick,
  onRemove,
}: {
  cover?: string | null;
  /** The address of the picture the event shows now, so that it can be reworked. */
  current?: string;
  /** The name of a file picked but not yet sent. */
  chosen?: string;
  busy?: boolean;
  error?: Error | null;
  onPick: (file: File) => void;
  onRemove?: () => void;
}) {
  const id = useId();
  const [problem, setProblem] = useState<string | null>(null);

  const [picture, setPicture] = useState<Picture | null>(null);

  function frame(source: Blob | string) {
    setProblem(null);
    loadPicture(source)
      .then(setPicture)
      .catch(() => setProblem('That picture could not be opened.'));
  }

  function pick(file: File | undefined) {
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) return setProblem('Choose a JPEG, PNG or WebP image.');
    if (file.size > MAX_BYTES) return setProblem('The image must be 15 MB or smaller.');
    frame(file);
  }

  return (
    <div className="panel flex flex-wrap items-start gap-4 p-5">
      {cover && (
        <img
          src={apiUrl(cover)}
          alt="Current cover"
          className="aspect-[2/3] w-24 rounded-lg object-cover"
        />
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <p className="font-bold">Cover</p>
        <p className="text-muted text-sm">
          {cover
            ? 'Shown instead of the built-in artwork.'
            : 'Optional. A tall image (2:3) fits best; without one, built-in artwork is shown.'}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor={id} className="btn-secondary cursor-pointer">
            {cover ? 'Change cover' : 'Add cover'}
          </label>
          <input
            id={id}
            type="file"
            accept={ACCEPTED.join(',')}
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              pick(e.target.files?.[0]);
              // So that choosing the same file again is noticed.
              e.target.value = '';
            }}
          />
          {current && (
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() => frame(current)}
            >
              Crop current cover
            </button>
          )}
          {cover && onRemove && (
            <button type="button" className="btn-secondary" disabled={busy} onClick={onRemove}>
              Remove cover
            </button>
          )}
          {chosen && <span className="text-sm break-all">{chosen}</span>}
          {busy && <span className="text-muted text-sm">Saving…</span>}
        </div>
        {(problem || error) && <Notice tone="error">{problem ?? error?.message}</Notice>}
      </div>
      {picture && (
        <CropDialog
          picture={picture}
          onClose={() => setPicture(null)}
          onSave={(file) => {
            setPicture(null);
            onPick(file);
          }}
        />
      )}
    </div>
  );
}

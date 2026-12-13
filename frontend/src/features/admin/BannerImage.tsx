import { useId, useState } from 'react';
import { Notice } from '../../components/states';
import { loadPicture, type Picture } from '../../lib/crop-image';
import { CropDialog } from './CropDialog';

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 15 * 1024 * 1024;

/** Choose a wide picture for a banner and frame it as 16:9. */
export function BannerImage({
  hasImage,
  busy,
  onPick,
  onRemove,
}: {
  hasImage: boolean;
  busy: boolean;
  onPick: (file: File) => void;
  onRemove: () => void;
}) {
  const id = useId();
  const [picture, setPicture] = useState<Picture | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  function pick(file: File | undefined) {
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) return setProblem('Choose a JPEG, PNG or WebP image.');
    if (file.size > MAX_BYTES) return setProblem('The image must be 15 MB or smaller.');
    setProblem(null);
    loadPicture(file)
      .then(setPicture)
      .catch(() => setProblem('That picture could not be opened.'));
  }

  return (
    <>
      <label htmlFor={id} className="btn-secondary cursor-pointer">
        {hasImage ? 'Change image' : 'Add image'}
      </label>
      <input
        id={id}
        type="file"
        accept={ACCEPTED.join(',')}
        disabled={busy}
        className="sr-only"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {hasImage && (
        <button type="button" className="btn-secondary" disabled={busy} onClick={onRemove}>
          Remove image
        </button>
      )}
      {problem && <Notice tone="error">{problem}</Notice>}
      {picture && (
        <CropDialog
          picture={picture}
          wide
          onClose={() => setPicture(null)}
          onSave={(file) => {
            setPicture(null);
            onPick(file);
          }}
        />
      )}
    </>
  );
}

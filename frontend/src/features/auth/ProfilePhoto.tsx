import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { apiUrl } from '../../api/client';
import { api } from '../../api/endpoints';
import { sessionStore } from '../../api/session-store';
import { Notice } from '../../components/states';
import { loadPicture, type Picture } from '../../lib/crop-image';
import type { User } from '../../lib/types';
import { CropDialog } from '../admin/CropDialog';

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
/** For the original: only the cropped square, far smaller, is uploaded. */
const MAX_BYTES = 15 * 1024 * 1024;

const keep = ({ user }: { user: User }) => {
  const now = sessionStore.get();
  if (now) sessionStore.set({ ...now, user });
};

/** Choose, frame or remove the picture shown in the top bar. */
export function ProfilePhoto({ user }: { user: User }) {
  const id = useId();
  const [picture, setPicture] = useState<Picture | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const save = useMutation({ mutationFn: api.setPhoto, onSuccess: keep });
  const remove = useMutation({ mutationFn: api.removePhoto, onSuccess: keep });
  const busy = save.isPending || remove.isPending;
  const failed = problem ?? save.error?.message ?? remove.error?.message;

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
    <div className="mb-5 flex flex-wrap items-center gap-4">
      {user.avatar ? (
        <img src={apiUrl(user.avatar)} alt="" className="size-20 rounded-full object-cover" />
      ) : (
        <span
          aria-hidden="true"
          className="bg-brand/10 text-brand grid size-20 place-items-center rounded-full text-3xl font-bold"
        >
          {user.name.trim().charAt(0).toUpperCase()}
        </span>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={id}
          type="file"
          accept={ACCEPTED.join(',')}
          disabled={busy}
          className="peer sr-only"
          onChange={(e) => {
            pick(e.target.files?.[0]);
            // So that choosing the same file again is noticed.
            e.target.value = '';
          }}
        />
        <label htmlFor={id} className="btn-secondary peer-focus-visible:outline-2 cursor-pointer">
          Choose photo
        </label>
        {user.avatar && (
          <button
            type="button"
            className="btn-danger"
            disabled={busy}
            onClick={() => remove.mutate()}
          >
            Remove photo
          </button>
        )}
        {busy && <span className="text-muted text-sm">Saving…</span>}
      </div>
      {failed && <Notice tone="error">{failed}</Notice>}
      {picture && (
        <CropDialog
          picture={picture}
          round
          onClose={() => setPicture(null)}
          onSave={(file) => {
            setPicture(null);
            save.mutate(file);
          }}
        />
      )}
    </div>
  );
}

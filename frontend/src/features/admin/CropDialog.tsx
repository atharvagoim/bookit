import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Notice } from '../../components/states';
import { cropRect, cropToFile, type Framing, type Picture } from '../../lib/crop-image';

const SLIDERS = [
  { key: 'zoom', label: 'Zoom', min: 1, max: 4 },
  { key: 'x', label: 'Left to right', min: 0, max: 1 },
  { key: 'y', label: 'Top to bottom', min: 0, max: 1 },
] as const;

/** Frame a picture in the tall shape covers are shown in. */
export function CropDialog({
  picture,
  wide,
  round,
  onSave,
  onClose,
}: {
  picture: Picture;
  /** 16:9 for a banner; otherwise the 2:3 of a cover. */
  wide?: boolean;
  /** A square, for a profile photo. */
  round?: boolean;
  onSave: (file: File) => void;
  onClose: () => void;
}) {
  const [framing, setFraming] = useState<Framing>({ zoom: 1, x: 0.5, y: 0.5 });
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const ratio = round ? 1 : wide ? 16 / 9 : undefined;
  const rect = cropRect(picture.width, picture.height, framing, ratio);

  async function save() {
    setSaving(true);
    setProblem(null);
    try {
      onSave(await cropToFile(picture.url, rect));
    } catch (error) {
      setProblem((error as Error).message);
      setSaving(false);
    }
  }

  return (
    <Dialog
      title={round ? 'Crop profile photo' : wide ? 'Crop banner image' : 'Crop cover'}
      onClose={onClose}
    >
      <div className="space-y-4">
        {/* The picture is scaled and shifted so the chosen piece fills the frame. */}
        <div
          className={`bg-line relative mx-auto overflow-hidden rounded-xl ${round ? 'aspect-square w-56 rounded-full' : wide ? 'aspect-video w-full' : 'aspect-[2/3] w-44 sm:w-56'}`}
        >
          <img
            src={picture.url}
            alt="Cover being cropped"
            className="absolute max-w-none"
            style={{
              width: `${(picture.width / rect.width) * 100}%`,
              left: `${(-rect.x / rect.width) * 100}%`,
              top: `${(-rect.y / rect.height) * 100}%`,
            }}
          />
        </div>
        {SLIDERS.map(({ key, label, min, max }) => (
          <label key={key} className="flex items-center gap-3 text-sm font-semibold">
            <span className="w-28 shrink-0">{label}</span>
            <input
              type="range"
              aria-label={label}
              min={min}
              max={max}
              step={0.01}
              value={framing[key]}
              onChange={(e) => setFraming({ ...framing, [key]: Number(e.target.value) })}
              className="accent-brand min-h-8 w-full"
            />
          </label>
        ))}
        {problem && <Notice tone="error">{problem}</Notice>}
        <button type="button" className="btn-primary w-full" disabled={saving} onClick={save}>
          {saving ? 'Cropping…' : round ? 'Save photo' : 'Save cover'}
        </button>
      </div>
    </Dialog>
  );
}

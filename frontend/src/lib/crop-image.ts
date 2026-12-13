/** Covers are tall posters. */
const RATIO = 2 / 3;
const OUTPUT_WIDTH = 720;

export interface Framing {
  /** 1 is the largest piece that fits; 2 is half as wide. */
  zoom: number;
  /** Where the piece sits, from 0 (left or top) to 1 (right or bottom). */
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Picture {
  url: string;
  width: number;
  height: number;
}

/** The 2:3 piece of a picture that the framing picks, always inside it. */
export function cropRect(width: number, height: number, { zoom, x, y }: Framing): Rect {
  const widest = Math.min(width, height * RATIO);
  const cropWidth = widest / zoom;
  const cropHeight = cropWidth / RATIO;
  return {
    x: Math.round((width - cropWidth) * x),
    y: Math.round((height - cropHeight) * y),
    width: Math.round(cropWidth),
    height: Math.round(cropHeight),
  };
}

async function draw(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** Reads a chosen file, or fetches a picture already on the site, ready to be framed. */
export async function loadPicture(source: Blob | string): Promise<Picture> {
  // Fetched rather than linked, so the canvas may read it back; "reload" avoids a cached copy
  // that was requested without permission to do so.
  const blob =
    typeof source === 'string'
      ? await fetch(source, { cache: 'reload' }).then((response) => {
          if (!response.ok) throw new Error('That cover could not be loaded');
          return response.blob();
        })
      : source;
  const url = URL.createObjectURL(blob);
  const image = await draw(url);
  return { url, width: image.naturalWidth, height: image.naturalHeight };
}

/** The framed piece as a web-sized JPEG. */
export async function cropToFile(url: string, rect: Rect): Promise<File> {
  const image = await draw(url);
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(OUTPUT_WIDTH, rect.width);
  canvas.height = Math.round(canvas.width / RATIO);
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    image,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.9));
  if (!blob) throw new Error('The picture could not be cropped');
  return new File([blob], 'cover.jpg', { type: 'image/jpeg' });
}

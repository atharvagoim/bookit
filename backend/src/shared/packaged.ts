import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Finds a file that ships with the server without being code. `beside` is where it is in the
 * repository and in the Docker image. Vercel packs the same file under `backend/` but moves the
 * code, so there it is looked for from the directory the server runs in.
 *
 * Write `beside` as `new URL('…', import.meta.url)`: Vercel finds out what to pack by reading that.
 */
export const packaged = (beside: URL, name: string): URL =>
  existsSync(beside)
    ? beside
    : new URL(name, pathToFileURL(`${resolve(process.cwd(), 'backend')}/`));

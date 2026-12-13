import { eq, inArray } from 'drizzle-orm';
import express, { type RequestHandler } from 'express';
import type { Database, Executor } from '../../db/client.js';
import { eventCovers, events } from '../../db/schema.js';
import { AppError, notFound, validationError } from '../../shared/errors.js';
import { parseId } from '../../shared/validation.js';
import type { EventCache } from './events.cache.js';

export const MAX_COVER_BYTES = 3 * 1024 * 1024;

/** The picture types accepted, each with the bytes a real one starts with. SVG can run scripts. */
export const TYPES: Record<string, (data: Buffer) => boolean> = {
  'image/jpeg': (d) => d.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
  'image/png': (d) => d.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  'image/webp': (d) =>
    d.toString('latin1', 0, 4) === 'RIFF' && d.toString('latin1', 8, 12) === 'WEBP',
};

/** The picture in a request body, checked to be the type it claims. */
export function pictureOf(req: { body: unknown; get(name: string): string | undefined }) {
  const contentType = req.get('content-type')?.split(';')[0]?.trim() ?? '';
  const data = req.body;
  if (!Buffer.isBuffer(data)) {
    throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Upload a JPEG, PNG or WebP image');
  }
  if (!TYPES[contentType]?.(data)) {
    throw validationError([{ field: 'image', message: 'That file is not the image it claims' }]);
  }
  return { contentType, data };
}

export const coverBody = express.raw({ type: Object.keys(TYPES), limit: MAX_COVER_BYTES });

/** The address of each event's cover, for those that have one. It changes with every upload. */
export async function coverUrls(db: Executor, eventIds: string[]) {
  const found = new Map<string, string>();
  if (!eventIds.length) return found;
  const rows = await db
    .select({ eventId: eventCovers.eventId, updatedAt: eventCovers.updatedAt })
    .from(eventCovers)
    .where(inArray(eventCovers.eventId, eventIds));
  for (const { eventId, updatedAt } of rows) {
    found.set(eventId, `/api/events/${eventId}/cover?v=${updatedAt.getTime()}`);
  }
  return found;
}

/** Public, as an <img> cannot send a token: a cover is publicity, not private data. */
export function getCover(db: Database): RequestHandler {
  return async (req, res) => {
    const [cover] = await db
      .select()
      .from(eventCovers)
      .where(eq(eventCovers.eventId, parseId(req.params.id, 'Cover')));
    if (!cover) throw notFound('Cover');
    res.set({
      'Content-Type': cover.contentType,
      // The site may be on another origin than the API.
      'Cross-Origin-Resource-Policy': 'cross-origin',
      // A versioned address never changes what it shows.
      'Cache-Control': req.query.v ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    res.end(cover.data);
  };
}

export function putCover(db: Database, cache: EventCache): RequestHandler {
  return async (req, res) => {
    const eventId = parseId(req.params.id, 'Event');
    const { contentType, data } = pictureOf(req);
    const [event] = await db.select({ id: events.id }).from(events).where(eq(events.id, eventId));
    if (!event) throw notFound('Event');
    const cover = { contentType, data, updatedAt: new Date() };
    await db
      .insert(eventCovers)
      .values({ eventId, ...cover })
      .onConflictDoUpdate({ target: eventCovers.eventId, set: cover });
    await cache.changed(eventId);
    res.status(204).end();
  };
}

export function deleteCover(db: Database, cache: EventCache): RequestHandler {
  return async (req, res) => {
    const eventId = parseId(req.params.id, 'Event');
    await db.delete(eventCovers).where(eq(eventCovers.eventId, eventId));
    await cache.changed(eventId);
    res.status(204).end();
  };
}

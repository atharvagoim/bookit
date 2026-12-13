import { asc, eq, sql } from 'drizzle-orm';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { Database } from '../../db/client.js';
import { banners, events } from '../../db/schema.js';
import { conflict, notFound } from '../../shared/errors.js';
import { parse, parseId, type Clock } from '../../shared/validation.js';
import { coverBody, coverUrls, pictureOf } from '../events/covers.js';
import { toEventDto } from '../events/events.service.js';

export const MAX_BANNERS = 5;

const pickSchema = z.object({ eventId: z.uuid() });
const moveSchema = z.object({ direction: z.enum(['up', 'down']) });

/** Every banner with its event, in showing order. The pictures themselves are not read. */
async function all(db: Database) {
  const rows = await db
    .select({
      id: banners.id,
      position: banners.position,
      hasImage: banners.contentType,
      updatedAt: banners.updatedAt,
      event: events,
    })
    .from(banners)
    .innerJoin(events, eq(banners.eventId, events.id))
    .orderBy(asc(banners.position), asc(banners.id));
  const covers = await coverUrls(
    db,
    rows.map((row) => row.event.id),
  );
  return rows.map(({ id, position, hasImage, updatedAt, event }) => ({
    id,
    position,
    startsAt: event.eventDate,
    image: hasImage ? `/api/banners/${id}/image?v=${updatedAt.getTime()}` : null,
    event: toEventDto(event, covers.get(event.id) ?? null),
  }));
}

const view = ({ id, image, event }: Awaited<ReturnType<typeof all>>[number]) => ({
  id,
  image,
  event,
});

async function requireEvent(db: Database, id: string) {
  const [event] = await db.select({ id: events.id }).from(events).where(eq(events.id, id));
  if (!event) throw notFound('Event');
}

async function change(db: Database, id: string, values: Partial<typeof banners.$inferInsert>) {
  const done = await db
    .update(banners)
    .set(values)
    .where(eq(banners.id, id))
    .returning({ id: banners.id });
  if (!done.length) throw notFound('Banner');
}

/** GET /api/banners for signed-in visitors: only events still to come. */
export function bannerList(db: Database, clock: Clock): RequestHandler {
  return async (_req, res) => {
    const now = clock();
    res.json({ data: (await all(db)).filter((b) => b.startsAt > now).map(view) });
  };
}

/** Public, as an <img> cannot send a token. */
export function bannerImage(db: Database): RequestHandler {
  return async (req, res) => {
    const [banner] = await db
      .select({ contentType: banners.contentType, data: banners.data })
      .from(banners)
      .where(eq(banners.id, parseId(req.params.id, 'Banner')));
    if (!banner?.data || !banner.contentType) throw notFound('Banner image');
    res.set({
      'Content-Type': banner.contentType,
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': req.query.v ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    res.end(banner.data);
  };
}

/** Mounted behind `requireAdmin`. */
export function bannerAdminRoutes(db: Database) {
  const router = Router();
  const bannerId = (value: unknown) => parseId(value, 'Banner');

  router.get('/', async (_req, res) => {
    res.json({ data: (await all(db)).map(view) });
  });

  router.post('/', async (req, res) => {
    const { eventId } = parse(pickSchema, req.body);
    await requireEvent(db, eventId);
    const existing = await all(db);
    if (existing.length >= MAX_BANNERS) {
      throw conflict('BANNER_LIMIT', `The home page shows ${MAX_BANNERS} banners at most`);
    }
    const [made] = await db
      .insert(banners)
      .values({ eventId, position: (existing.at(-1)?.position ?? 0) + 1 })
      .returning({ id: banners.id });
    res.status(201).json({ data: made });
  });

  router.put('/:id', async (req, res) => {
    const { eventId } = parse(pickSchema, req.body);
    await requireEvent(db, eventId);
    await change(db, bannerId(req.params.id), { eventId });
    res.status(204).end();
  });

  router.post('/:id/move', async (req, res) => {
    const id = bannerId(req.params.id);
    const { direction } = parse(moveSchema, req.body);
    const order = (await all(db)).map((b) => b.id);
    const from = order.indexOf(id);
    if (from < 0) throw notFound('Banner');
    const to = from + (direction === 'up' ? -1 : 1);
    if (to >= 0 && to < order.length) {
      [order[from], order[to]] = [order[to]!, order[from]!];
      // Every position in one statement, however many banners there are.
      const ids = sql.join(
        order.map((bannerRow) => sql`${bannerRow}::uuid`),
        sql`, `,
      );
      await db.update(banners).set({ position: sql`array_position(array[${ids}], ${banners.id})` });
    }
    res.status(204).end();
  });

  router.put('/:id/image', coverBody, async (req, res) => {
    const picture = pictureOf(req);
    await change(db, bannerId(req.params.id), { ...picture, updatedAt: new Date() });
    res.status(204).end();
  });

  router.delete('/:id/image', async (req, res) => {
    await change(db, bannerId(req.params.id), { contentType: null, data: null });
    res.status(204).end();
  });

  router.delete('/:id', async (req, res) => {
    await db.delete(banners).where(eq(banners.id, bannerId(req.params.id)));
    res.status(204).end();
  });

  return router;
}

import { Router, type RequestHandler } from 'express';
import { requireAdmin } from '../../middleware/authenticate.js';
import { paginationSchema, parse, parseId } from '../../shared/validation.js';
import { coverBody } from './covers.js';
import type { EventsService } from './events.service.js';
import {
  addSeatsSchema,
  createEventSchema,
  searchSchema,
  updateEventSchema,
} from './events.validators.js';

/** What anyone may see of the events. Reading only: there is nothing here that changes one. */
export function eventReadRoutes(service: EventsService): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    res.json(await service.search(parse(paginationSchema, req.query)));
  });

  router.get('/search', async (req, res) => {
    res.json(await service.search(parse(searchSchema, req.query)));
  });

  router.get('/:id', async (req, res) => {
    res.json({ data: await service.get(parseId(req.params.id, 'Event')) });
  });

  return router;
}

/** Mounted behind `authenticate`: here even reading requires a signed-in user. */
export function eventRoutes(
  service: EventsService,
  covers: { put: RequestHandler; remove: RequestHandler },
): Router {
  const router = Router();
  const eventId = (value: unknown) => parseId(value, 'Event');

  router.use(eventReadRoutes(service));

  router.post('/', requireAdmin, async (req, res) => {
    res.status(201).json({ data: await service.create(parse(createEventSchema, req.body)) });
  });

  router.put('/:id', requireAdmin, async (req, res) => {
    const input = parse(updateEventSchema, req.body);
    res.json({ data: await service.update(eventId(req.params.id), input) });
  });

  router.delete('/:id', requireAdmin, async (req, res) => {
    await service.delete(eventId(req.params.id));
    res.status(204).end();
  });

  router.put('/:id/cover', requireAdmin, coverBody, covers.put);
  router.delete('/:id/cover', requireAdmin, covers.remove);

  router.post('/:id/add-seats', requireAdmin, async (req, res) => {
    const { seats } = parse(addSeatsSchema, req.body);
    res.json({ data: await service.addSeats(eventId(req.params.id), seats) });
  });

  return router;
}

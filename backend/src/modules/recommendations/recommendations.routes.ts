import type { RequestHandler } from 'express';
import type { Database } from '../../db/client.js';
import { currentUser } from '../../middleware/authenticate.js';
import type { Clock } from '../../shared/validation.js';
import { bookedEvents, candidateEvents } from '../ai/recommendations.repository.js';
import { coverUrls } from '../events/covers.js';
import { toEventDto } from '../events/events.service.js';
import { recommend } from './content-based.js';

/** How many upcoming events are compared. */
const POOL = 300;

/** GET /api/recommendations. The customer's own picks, worked out here rather than by an AI. */
export function myRecommendationsHandler(db: Database, clock: Clock): RequestHandler {
  return async (req, res) => {
    const userId = currentUser(req).id;
    const [history, candidates] = await Promise.all([
      bookedEvents(db, userId),
      candidateEvents(db, userId, { now: clock(), limit: POOL }),
    ]);
    const { basis, events } = recommend(history, candidates);
    const covers = await coverUrls(
      db,
      events.map((e) => e.id),
    );
    const data = events.map((e) => toEventDto(e, covers.get(e.id) ?? null));
    res.json({ data: { basis, events: data } });
  };
}

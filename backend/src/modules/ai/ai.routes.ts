import { Router, type RequestHandler } from 'express';
import { AppError } from '../../shared/errors.js';
import { parse } from '../../shared/validation.js';
import { currentUser } from '../../middleware/authenticate.js';
import {
  analyticsSchema,
  assistantSchema,
  eventContentSchema,
  insightsSchema,
  interpretSearchSchema,
  recommendationsSchema,
  supportSchema,
} from './ai.validators.js';
import type { AssistantService } from './assistant.service.js';
import type { AnalyticsService } from './analytics.service.js';
import type { InsightsService } from './insights.service.js';
import type { RecommendationsService } from './recommendations.service.js';
import type { SupportService } from './support.service.js';
import type { SearchInterpreterService } from './search-interpreter.service.js';
import type { EventContentService } from './event-content.service.js';

/** Mounted behind `requireUser` and `requireAdmin`. `content` is absent when AI is not configured. */
export function aiRoutes(
  services: {
    content?: EventContentService;
    analytics?: AnalyticsService;
    insights?: InsightsService;
  },
  limiter: RequestHandler,
) {
  const router = Router();

  router.post('/event-content', limiter, async (req, res) => {
    const { content } = services;
    if (!content) {
      throw notConfigured();
    }
    res.json({ data: await content.generate(parse(eventContentSchema, req.body)) });
  });

  router.post('/analytics', limiter, async (req, res) => {
    if (!services.analytics) throw notConfigured();
    const { question } = parse(analyticsSchema, req.body);
    res.json({ data: await services.analytics.ask(question) });
  });

  router.post('/insights', limiter, async (req, res) => {
    if (!services.insights) throw notConfigured();
    const { days } = parse(insightsSchema, req.body);
    res.json({ data: await services.insights.generate(days) });
  });

  return router;
}

const notConfigured = () =>
  new AppError(503, 'AI_NOT_CONFIGURED', 'AI features are not set up on this server');

/**
 * POST /api/events/interpret-search. Returns filters only; the browser then runs the normal
 * search with them, so the AI never reads or returns event data.
 */
export function interpretSearchHandler(
  interpreter: SearchInterpreterService | undefined,
  limiter: RequestHandler,
): RequestHandler[] {
  return [
    limiter,
    async (req, res) => {
      if (!interpreter) throw notConfigured();
      const { query } = parse(interpretSearchSchema, req.body);
      res.json({ data: { filters: await interpreter.interpret(query) } });
    },
  ];
}

/** POST /api/support/ask. Answers from the caller's own bookings and the booking policies. */
export function supportAskHandler(
  support: SupportService | undefined,
  limiter: RequestHandler,
): RequestHandler[] {
  return [
    limiter,
    async (req, res) => {
      if (!support) throw notConfigured();
      const { question } = parse(supportSchema, req.body);
      res.json({ data: await support.ask(currentUser(req).id, question) });
    },
  ];
}

/** POST /api/recommendations. Picks come from real, bookable events the caller has not booked. */
export function recommendHandler(
  service: RecommendationsService | undefined,
  limiter: RequestHandler,
): RequestHandler[] {
  return [
    limiter,
    async (req, res) => {
      if (!service) throw notConfigured();
      const preferences = parse(recommendationsSchema, req.body);
      res.json({ data: await service.recommend(currentUser(req).id, preferences) });
    },
  ];
}

/** POST /api/assistant/ask. Searches events and answers from the policies and own bookings. */
export function assistantAskHandler(
  assistant: AssistantService | undefined,
  limiter: RequestHandler,
): RequestHandler[] {
  return [
    limiter,
    async (req, res) => {
      if (!assistant) throw notConfigured();
      const { question, history } = parse(assistantSchema, req.body);
      res.json({ data: await assistant.ask(currentUser(req).id, question, history) });
    },
  ];
}

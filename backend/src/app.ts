import { readFileSync } from 'node:fs';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import cors from 'cors';
import { sql } from 'drizzle-orm';
import express, { Router } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { parse as parseYaml } from 'yaml';
import type { Database } from './db/client.js';
import { authenticate, requireAdmin, requireAdminToRead } from './middleware/authenticate.js';
import { errorHandler, unknownRoute } from './middleware/error-handler.js';
import type { AuthProvider } from './modules/auth/auth.provider.js';
import {
  aiRoutes,
  assistantAskHandler,
  interpretSearchHandler,
  recommendHandler,
  supportAskHandler,
} from './modules/ai/ai.routes.js';
import { AnalyticsInterpreterService } from './modules/ai/analytics.interpreter.js';
import { AnalyticsService } from './modules/ai/analytics.service.js';
import { AssistantService } from './modules/ai/assistant.service.js';
import { policyRoutes } from './modules/policies/policies.routes.js';
import { RecommendationsService } from './modules/ai/recommendations.service.js';
import { InsightsService } from './modules/ai/insights.service.js';
import { EventContentService } from './modules/ai/event-content.service.js';
import { SearchInterpreterService } from './modules/ai/search-interpreter.service.js';
import { overviewHandler } from './modules/admin/overview.js';
import { SupportService } from './modules/ai/support.service.js';
import type { LlmProvider } from './modules/ai/llm.provider.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { getAvatar } from './modules/users/avatars.js';
import type { Mailer } from './modules/mail/mailer.js';
import { holds, type PaymentGateway } from './modules/payments/gateway.js';
import { razorpayWebhook } from './modules/payments/webhook.js';
import type { TokenVerifier } from './modules/auth/token-verifier.js';
import {
  bookEventHandler,
  bookingRoutes,
  emailBuyer,
  seatMapHandler,
  standsHandler,
  orderHandler,
} from './modules/bookings/bookings.routes.js';
import { BookingsService } from './modules/bookings/bookings.service.js';
import { cachedUserLookup } from './modules/users/user-cache.js';
import { myRecommendationsHandler } from './modules/recommendations/recommendations.routes.js';
import { bannerAdminRoutes, bannerImage, bannerList } from './modules/banners/banners.js';
import { deleteCover, getCover, putCover } from './modules/events/covers.js';
import { eventReadRoutes, eventRoutes } from './modules/events/events.routes.js';
import { adminListSchema } from './modules/events/events.validators.js';
import { EventCache, type EventCacheTtls } from './modules/events/events.cache.js';
import { EventsService } from './modules/events/events.service.js';
import type { ReadCache } from './shared/cache.js';
import { AppError } from './shared/errors.js';
import { rateLimiter, type LimiterFactory } from './shared/rate-limit.js';
import { packaged } from './shared/packaged.js';
import { paginationSchema, parse, type Clock } from './shared/validation.js';

export interface AppDependencies {
  db: Database;
  authProvider: AuthProvider;
  tokenVerifier: TokenVerifier;
  logger: Logger;
  corsOrigins: string[];
  trustProxy?: number;
  clock?: Clock;
  /** Absent when no Groq key is configured; AI endpoints then answer 503. */
  llm?: LlmProvider;
  /** Charges for bookings. Absent: they are confirmed without payment. */
  payments?: PaymentGateway;
  /** Sends the booking confirmation. Absent: none is sent. */
  mailer?: Mailer;
  /** How long seats are held while the customer pays. */
  holdMinutes?: number;
  /** What the scheduled sweep must send. Absent: there is no sweep endpoint. */
  cronSecret?: string;
  /** The demo accounts' password. Absent: there is no demo sign-in. */
  demoPassword?: string;
  /** Requests per window; see `DEFAULT_LIMITS`. */
  rateLimits?: { general: number; auth: number; ai?: number; search?: number; book?: number };
  /** Shared limiter in Redis. Absent: each server limits on its own. */
  limiterFactory?: LimiterFactory;
  /** Absent when Redis is not configured; reads then always go to the database. */
  cache?: ReadCache;
  cacheTtls?: EventCacheTtls;
  /** How long a customer's account is remembered between requests; 0 reads it every time. */
  authCacheSeconds?: number;
  /** True while the server has too much queued to take on more. */
  isOverloaded?: () => boolean;
}

export const openApiDocument = (): Record<string, unknown> =>
  parseYaml(
    readFileSync(packaged(new URL('../openapi.yaml', import.meta.url), 'openapi.yaml'), 'utf8'),
  );

const MINUTE = 60;
const DEFAULT_LIMITS = { general: 600, auth: 20, ai: 20, search: 120, book: 30 };

export function createApp({
  db,
  authProvider,
  tokenVerifier,
  logger,
  corsOrigins,
  trustProxy = 0,
  clock = () => new Date(),
  llm,
  payments,
  mailer,
  demoPassword,
  holdMinutes,
  cronSecret,
  rateLimits = DEFAULT_LIMITS,
  limiterFactory,
  cache,
  cacheTtls,
  authCacheSeconds = 0,
  isOverloaded,
}: AppDependencies) {
  const app = express();
  const limits = { ...DEFAULT_LIMITS, ...rateLimits };
  const limiter = (name: string, max: number, windowSeconds = 15 * MINUTE) =>
    rateLimiter({
      name,
      max,
      windowSeconds,
      remote: limiterFactory?.(name, max, windowSeconds),
      onFallback: (rule) => logger.warn({ rule }, 'Rate limiting locally: Redis unavailable'),
    });
  app.set('trust proxy', trustProxy);

  app.use(
    pinoHttp({
      logger,
      genReqId: () => randomUUID(),
      // Headers and bodies are not serialised, so tokens and passwords never reach the logs.
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, path: String(req.url).split('?')[0] }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(helmet());
  app.use(
    cors({
      origin: corsOrigins,
      // Lets the browser send the refresh cookie; only the listed origins are allowed.
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
      allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key'],
      exposedHeaders: ['Idempotent-Replayed'],
    }),
  );

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  // For load balancers: unlike /health, this says whether requests can actually be served.
  app.get('/health/ready', async (_req, res) => {
    try {
      await db.execute(sql`select 1`);
      res.json({ status: 'ready' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });
  // Refusing at once is kinder than queueing: the caller can retry and the queue can drain.
  // Health checks above are not affected.
  app.use('/api', (_req, res, next) => {
    if (!isOverloaded?.()) return next();
    res.set('Retry-After', '2');
    next(new AppError(503, 'BUSY', 'We are very busy right now. Please try again'));
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument()));

  app.get('/api/banners/:id/image', limiter('banner', limits.general * 5), bannerImage(db));
  // Ahead of the general limit, with a generous one of its own: a page asks for many at once.
  app.get('/api/events/:id/cover', limiter('cover', limits.general * 5), getCover(db));

  app.use(limiter('general', limits.general));

  const eventCache = new EventCache(cache, cacheTtls);
  const events = new EventsService(db, clock, eventCache);
  const bookings = new BookingsService(db, clock, eventCache, payments, {
    holdMinutes,
    log: logger,
  });
  // Ahead of the JSON parser: the signature covers the exact bytes Razorpay sent.
  if (holds(payments)) {
    app.post(
      '/api/payments/razorpay/webhook',
      ...razorpayWebhook(
        db,
        payments,
        bookings,
        (confirmed) => void emailBuyer(db, mailer, confirmed, logger),
      ),
    );
  }
  // Vercel Cron calls this with GET and the secret as a bearer token.
  if (cronSecret) {
    const expected = Buffer.from(`Bearer ${cronSecret}`);
    const sweep: express.RequestHandler = async (req, res) => {
      const given = Buffer.from(req.get('authorization') ?? '');
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
      }
      res.json({ data: await bookings.sweep() });
    };
    app.get('/api/internal/sweep', sweep);
    app.post('/api/internal/sweep', sweep);
  }
  // A chat with its history is larger than any other request; only that route may send it.
  app.use('/api/assistant', express.json({ limit: '32kb' }));
  app.use(express.json({ limit: '10kb' }));
  app.use('/api/policies', policyRoutes());

  const userLookup = cachedUserLookup(db, authCacheSeconds, () => clock().getTime());
  const requireUser = authenticate(tokenVerifier, db, userLookup);
  const requireFreshUser = authenticate(tokenVerifier, db);
  app.use(
    '/api/auth',
    authRoutes(
      new AuthService(authProvider, db, demoPassword),
      requireFreshUser,
      limiter('auth', limits.auth),
      // Looser than sign-in: every opened tab asks once.
      limiter('auth-refresh', limits.auth * 6),
      getAvatar(db),
    ),
  );

  const eventsRouter = Router();
  // After sign-in, so these are counted per account. Only GET requests count as searches.
  const searchLimit = limiter('search', limits.search, MINUTE);
  eventsRouter.use((req, res, next) =>
    req.method === 'GET' ? searchLimit(req, res, next) : next(),
  );
  eventsRouter.post(
    '/interpret-search',
    ...interpretSearchHandler(
      llm && new SearchInterpreterService(llm, clock),
      limiter('ai-search', limits.ai),
    ),
  );
  eventsRouter.post(
    '/:id/book',
    limiter('book', limits.book, MINUTE),
    bookEventHandler(bookings, mailer),
  );
  eventsRouter.post('/:id/order', limiter('order', limits.book, MINUTE), orderHandler(bookings));
  eventsRouter.get('/:id/seats', seatMapHandler(bookings));
  eventsRouter.get('/:id/stands', standsHandler(bookings));
  eventsRouter.use(
    eventRoutes(events, { put: putCover(db, eventCache), remove: deleteCover(db, eventCache) }),
  );
  app.use('/api/events', requireUser, eventsRouter);

  // For guests: the same answers as above, without an account. /api/events itself stays protected,
  // as the assessment asks, and booking always needs signing in.
  const guests = Router();
  guests.get('/:id/seats', seatMapHandler(bookings));
  guests.get('/:id/stands', standsHandler(bookings));
  guests.use(eventReadRoutes(events));
  const home = Router();
  home.get('/banners', bannerList(db, clock));
  home.get('/recommendations', myRecommendationsHandler(db, clock));
  home.use('/events', guests);
  app.use('/api/public', limiter('guest-search', limits.search, MINUTE), home);
  app.use(
    '/api/bookings',
    requireUser,
    bookingRoutes(bookings, { mailer, limiter: limiter('confirm', limits.book, MINUTE) }),
  );

  const support = Router();
  support.post(
    '/ask',
    ...supportAskHandler(
      llm && new SupportService(llm, bookings),
      limiter('ai-support', limits.ai),
    ),
  );
  app.use('/api/support', requireUser, support);

  const assistant = Router();
  assistant.post(
    '/ask',
    ...assistantAskHandler(
      llm && new AssistantService(llm, events, bookings, clock),
      limiter('ai-assistant', limits.ai),
    ),
  );
  app.use('/api/assistant', requireUser, assistant);

  const recommendations = Router();
  recommendations.post(
    '/',
    ...recommendHandler(
      llm && new RecommendationsService(llm, db, clock),
      limiter('ai-recommend', limits.ai),
    ),
  );
  recommendations.get('/', myRecommendationsHandler(db, clock));
  app.use('/api/recommendations', requireUser, recommendations);

  app.get('/api/banners', requireUser, bannerList(db, clock));
  // Which checkout the browser should show.
  app.get('/api/payments/config', requireUser, (_req, res) => {
    res.json({ data: { provider: payments?.provider ?? 'none' } });
  });

  const admin = Router();
  admin.get('/overview', overviewHandler(db, clock));
  admin.use('/banners', bannerAdminRoutes(db));
  admin.get('/events', async (req, res) => {
    res.json(await events.listAll(parse(adminListSchema, req.query)));
  });
  admin.get('/bookings', async (req, res) => {
    const page = await bookings.listAll(parse(paginationSchema, req.query));
    // Anyone can open the demo, so it never shows who real customers are.
    const customer = { name: 'Customer', email: 'Hidden in the demo' };
    res.json(req.user?.demo ? { ...page, data: page.data.map((b) => ({ ...b, customer })) } : page);
  });
  // These are POST for their questions but change nothing.
  app.use(
    '/api/admin/ai',
    requireUser,
    requireAdminToRead,
    aiRoutes(
      {
        content: llm && new EventContentService(llm),
        analytics:
          llm && new AnalyticsService(new AnalyticsInterpreterService(llm, clock), db, clock),
        insights: llm && new InsightsService(llm, db, clock),
      },
      limiter('ai-admin', limits.ai),
    ),
  );
  app.use('/api/admin', requireUser, requireAdmin, admin);

  app.use(unknownRoute);
  app.use(errorHandler(logger));
  return app;
}

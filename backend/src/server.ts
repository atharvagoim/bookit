import { RazorpayGateway } from './modules/payments/razorpay-gateway.js';
import { MockPaymentGateway } from './modules/payments/mock-gateway.js';
import { attachDatabasePool } from '@vercel/functions';
import { pino } from 'pino';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createRedis } from './config/redis.js';
import { createDatabase, poolOverloaded, sslOptions } from './db/client.js';
import { smtpMailer } from './modules/mail/mailer.js';
import { GroqProvider } from './modules/ai/groq.provider.js';
import { SupabaseAuthProvider } from './modules/auth/supabase-auth.provider.js';
import { createSupabaseTokenVerifier } from './modules/auth/token-verifier.js';

const env = loadEnv();
const logger = pino({ level: env.LOG_LEVEL });
const { db, pool } = createDatabase(
  env.DATABASE_URL,
  sslOptions(env.DATABASE_SSL, env.DATABASE_CA_CERT),
  {
    max: env.DB_POOL_MAX,
    connectTimeoutMs: env.DB_CONNECT_TIMEOUT_MS,
    lockTimeoutMs: env.DB_LOCK_TIMEOUT_MS,
  },
);
// On Vercel, lets idle connections close before the server is paused. Does nothing elsewhere.
attachDatabasePool(pool);
pool.on('error', () => logger.error('Idle database connection failed'));

const app = createApp({
  db,
  // Razorpay in test mode when its keys are set; otherwise a simulation. No money moves either way.
  payments:
    env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET
      ? new RazorpayGateway(
          env.RAZORPAY_KEY_ID,
          env.RAZORPAY_KEY_SECRET,
          fetch,
          env.RAZORPAY_WEBHOOK_SECRET,
        )
      : new MockPaymentGateway(),
  mailer: env.SMTP_URL && env.MAIL_FROM ? smtpMailer(env.SMTP_URL, env.MAIL_FROM) : undefined,
  demoPassword: env.DEMO_PASSWORD,
  holdMinutes: env.BOOKING_HOLD_MINUTES,
  cronSecret: env.CRON_SECRET,
  logger,
  corsOrigins: env.CORS_ORIGINS,
  trustProxy: env.TRUST_PROXY,
  authCacheSeconds: env.AUTH_CACHE_SECONDS,
  isOverloaded: poolOverloaded(pool, env.DB_MAX_WAITING),
  ...createRedis(env, logger),
  cacheTtls: {
    listSeconds: env.CACHE_TTL_LIST_SECONDS,
    detailSeconds: env.CACHE_TTL_DETAIL_SECONDS,
    seatsSeconds: env.CACHE_TTL_SEATS_SECONDS,
  },
  rateLimits: {
    general: env.RATE_LIMIT_GENERAL,
    auth: env.RATE_LIMIT_AUTH,
    ai: env.RATE_LIMIT_AI,
    search: env.RATE_LIMIT_SEARCH,
    book: env.RATE_LIMIT_BOOK,
  },
  llm: env.GROQ_API_KEY
    ? new GroqProvider({
        apiKey: env.GROQ_API_KEY,
        model: env.GROQ_MODEL,
        timeoutMs: env.GROQ_TIMEOUT_MS,
        onProblem: (problem) => logger.warn(problem, 'Groq request failed'),
      })
    : undefined,
  authProvider: SupabaseAuthProvider.fromConfig(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY),
  tokenVerifier: createSupabaseTokenVerifier({
    supabaseUrl: env.SUPABASE_URL,
    jwtSecret: env.SUPABASE_JWT_SECRET,
  }),
});

/** Vercel calls this itself, request by request. Anywhere else it listens on a port. */
export default app;

if (!process.env.VERCEL) {
  const server = app.listen({ port: env.PORT, backlog: env.LISTEN_BACKLOG }, () =>
    logger.info({ port: env.PORT }, 'API listening'),
  );

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      server.close(() => void pool.end().then(() => process.exit(0)));
    });
  }
}

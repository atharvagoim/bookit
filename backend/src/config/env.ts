import { z } from 'zod';

const count = (fallback: number) => z.coerce.number().int().positive().default(fallback);

const fields = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DATABASE_SSL: z.enum(['disable', 'require', 'verify']).default('require'),
  DATABASE_CA_CERT: z.string().optional(),
  SUPABASE_URL: z.url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  /** Only for projects still signing tokens with the legacy shared secret. */
  SUPABASE_JWT_SECRET: z.string().min(32).optional(),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    )
    .refine((origins) => !origins.includes('*'), 'Wildcard CORS origins are not allowed'),
  /** Optional: without a key the AI features are switched off. Server-side only. */
  GROQ_API_KEY: z.string().min(1).optional(),
  GROQ_MODEL: z.string().min(1).default('qwen/qwen3.8-27b'),
  GROQ_TIMEOUT_MS: z.coerce.number().int().positive().max(60_000).default(15_000),
  /** Optional: booking emails over SMTP. Set both or neither. Server-side only. */
  SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
  MAIL_FROM: z.string().min(3).optional(),
  /** Optional: switches on the one-click demo sign-in. See `npm run demo:setup`. */
  DEMO_PASSWORD: z.string().min(16).optional(),
  /** Optional: Razorpay test mode. Set both or neither; without them checkout is a mock. */
  RAZORPAY_KEY_ID: z
    .string()
    .regex(/^rzp_test_[A-Za-z0-9]+$/, 'Only a Razorpay test key (rzp_test_...) is supported')
    .optional(),
  RAZORPAY_KEY_SECRET: z.string().min(1).optional(),
  /** Optional: lets Razorpay tell the server about payments itself. Dashboard > Webhooks. */
  RAZORPAY_WEBHOOK_SECRET: z.string().min(8).optional(),
  /** How long seats are held while the customer pays. */
  BOOKING_HOLD_MINUTES: z.coerce.number().int().min(1).max(30).default(10),
  /** Optional: the secret Vercel Cron sends to the sweep of holds that have run out. */
  CRON_SECRET: z.string().min(16).optional(),
  /** Optional: caching and shared rate limits. Set both or neither. Server-side only. */
  UPSTASH_REDIS_REST_URL: z.url({ protocol: /^https$/ }).optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  REDIS_TIMEOUT_MS: count(500),
  CACHE_TTL_LIST_SECONDS: count(60),
  CACHE_TTL_DETAIL_SECONDS: count(300),
  /** Seat counts shown in lists and on events, kept apart from the rest so bookings need not clear it. */
  CACHE_TTL_SEATS_SECONDS: z.coerce.number().int().min(1).max(30).default(4),
  RATE_LIMIT_GENERAL: count(600),
  RATE_LIMIT_AUTH: count(20),
  RATE_LIMIT_AI: count(20),
  RATE_LIMIT_SEARCH: count(120),
  RATE_LIMIT_BOOK: count(30),
  /** Database connections per process; processes times this must fit the pooler's limit. */
  DB_POOL_MAX: count(10),
  DB_CONNECT_TIMEOUT_MS: count(3000),
  DB_LOCK_TIMEOUT_MS: count(2000),
  /** Requests queueing for a connection before new ones are refused. */
  DB_MAX_WAITING: count(100),
  AUTH_CACHE_SECONDS: z.coerce.number().int().min(0).max(60).default(10),
  /** Connections the operating system may hold waiting to be accepted during a burst. */
  LISTEN_BACKLOG: count(2048),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
});

const envSchema = fields
  .refine((env) => Boolean(env.SMTP_URL) === Boolean(env.MAIL_FROM), {
    path: ['MAIL_FROM'],
    message: 'Set the SMTP URL and the sender together, or neither',
  })
  .refine((env) => Boolean(env.RAZORPAY_KEY_ID) === Boolean(env.RAZORPAY_KEY_SECRET), {
    path: ['RAZORPAY_KEY_SECRET'],
    message: 'Set the Razorpay key ID and secret together, or neither',
  })
  .refine((env) => !env.RAZORPAY_WEBHOOK_SECRET || Boolean(env.RAZORPAY_KEY_ID), {
    path: ['RAZORPAY_WEBHOOK_SECRET'],
    message: 'A webhook secret needs the Razorpay keys as well',
  })
  .refine((env) => Boolean(env.UPSTASH_REDIS_REST_URL) === Boolean(env.UPSTASH_REDIS_REST_TOKEN), {
    path: ['UPSTASH_REDIS_REST_TOKEN'],
    message: 'Set the Redis URL and token together, or neither',
  });

export type Env = z.infer<typeof envSchema>;
type Source = Record<string, string | undefined>;

/** What suits Vercel, used where nothing else was set. */
const onVercel = ({ VERCEL, VERCEL_PROJECT_PRODUCTION_URL: domain }: Source): Source =>
  VERCEL
    ? {
        // Vercel is the one proxy in front, and sets the visitor's address itself.
        TRUST_PROXY: '1',
        // Many copies of the server may run at once, sharing the database's few connections.
        DB_POOL_MAX: '3',
        ...(domain && { CORS_ORIGINS: `https://${domain}` }),
      }
    : {};

/** Validates configuration at startup. Messages name the variable but never echo its value. */
export function loadEnv(source: Source = process.env): Env {
  // Treat `KEY=` in a .env file as unset.
  const defined = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
  const result = envSchema.safeParse({ ...onVercel(defined), ...defined });
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${problems.join('\n')}`);
  }
  return result.data;
}

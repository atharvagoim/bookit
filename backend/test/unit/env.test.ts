import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config/env.js';

const valid = {
  DATABASE_URL: 'postgres://user:pw@localhost:5432/db',
  SUPABASE_URL: 'https://abc.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'publishable',
};

describe('loadEnv', () => {
  it('applies defaults and splits CORS origins', () => {
    const env = loadEnv({ ...valid, CORS_ORIGINS: 'http://a.test, http://b.test' });
    expect(env.PORT).toBe(4000);
    expect(env.DATABASE_SSL).toBe('require');
    expect(env.CORS_ORIGINS).toEqual(['http://a.test', 'http://b.test']);
  });

  it('treats empty values as unset', () => {
    expect(loadEnv({ ...valid, SUPABASE_JWT_SECRET: '' }).SUPABASE_JWT_SECRET).toBeUndefined();
  });

  it('names missing variables', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
  });

  it('refuses wildcard CORS', () => {
    expect(() => loadEnv({ ...valid, CORS_ORIGINS: '*' })).toThrow(/Wildcard/);
  });

  it('does not echo secret values in errors', () => {
    expect(() => loadEnv({ ...valid, SUPABASE_JWT_SECRET: 'short-secret' })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('short-secret') }),
    );
  });
});

describe('loadEnv: Groq', () => {
  it('leaves AI features disabled when no key is set', () => {
    expect(loadEnv(valid).GROQ_API_KEY).toBeUndefined();
  });

  it('reads the key and defaults the model', () => {
    const env = loadEnv({ ...valid, GROQ_API_KEY: 'gsk_test_key' });
    expect(env.GROQ_API_KEY).toBe('gsk_test_key');
    expect(env.GROQ_MODEL).toBe('qwen/qwen3.8-27b');
  });

  it('does not echo the key in validation errors', () => {
    expect(() => loadEnv({ ...valid, GROQ_API_KEY: 'gsk_secret', GROQ_TIMEOUT_MS: 'abc' })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('gsk_secret') }),
    );
  });
});

describe('loadEnv: Redis', () => {
  const redis = {
    UPSTASH_REDIS_REST_URL: 'https://example.upstash.io',
    UPSTASH_REDIS_REST_TOKEN: 'secret-token',
  };

  it('leaves Redis off when nothing is set', () => {
    const env = loadEnv(valid);
    expect(env.UPSTASH_REDIS_REST_URL).toBeUndefined();
    expect(env.CACHE_TTL_LIST_SECONDS).toBe(60);
    expect(env.CACHE_TTL_DETAIL_SECONDS).toBe(300);
    expect(env.REDIS_TIMEOUT_MS).toBe(500);
  });

  it('reads the credentials and overrides', () => {
    const env = loadEnv({
      ...valid,
      ...redis,
      CACHE_TTL_LIST_SECONDS: '30',
      RATE_LIMIT_SEARCH: '9',
    });
    expect(env.UPSTASH_REDIS_REST_URL).toBe('https://example.upstash.io');
    expect(env.CACHE_TTL_LIST_SECONDS).toBe(30);
    expect(env.RATE_LIMIT_SEARCH).toBe(9);
    expect(env.RATE_LIMIT_BOOK).toBe(30);
  });

  it.each([
    ['only the URL', { UPSTASH_REDIS_REST_URL: redis.UPSTASH_REDIS_REST_URL }],
    ['only the token', { UPSTASH_REDIS_REST_TOKEN: redis.UPSTASH_REDIS_REST_TOKEN }],
    ['an insecure URL', { ...redis, UPSTASH_REDIS_REST_URL: 'http://example.upstash.io' }],
    ['a zero TTL', { CACHE_TTL_LIST_SECONDS: '0' }],
  ])('rejects %s without echoing the token', (_label, extra) => {
    expect(() => loadEnv({ ...valid, ...extra })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('secret-token') }),
    );
  });
});

describe('Razorpay settings', () => {
  const base = {
    DATABASE_URL: 'postgres://u:p@localhost:5432/db',
    SUPABASE_URL: 'https://x.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'k',
    CORS_ORIGINS: 'http://localhost:5173',
  };
  const test = { RAZORPAY_KEY_ID: 'rzp_test_abc123', RAZORPAY_KEY_SECRET: 's' };

  it('accepts test keys, or none', () => {
    expect(loadEnv({ ...base, ...test }).RAZORPAY_KEY_ID).toBe('rzp_test_abc123');
    expect(loadEnv(base).RAZORPAY_KEY_ID).toBeUndefined();
  });

  it('refuses live keys and half a pair', () => {
    expect(() => loadEnv({ ...base, ...test, RAZORPAY_KEY_ID: 'rzp_live_abc' })).toThrow();
    expect(() => loadEnv({ ...base, RAZORPAY_KEY_ID: 'rzp_test_abc' })).toThrow();
  });

  it('holds seats for 10 minutes unless told otherwise, and never for long', () => {
    expect(loadEnv(valid).BOOKING_HOLD_MINUTES).toBe(10);
    expect(loadEnv({ ...valid, BOOKING_HOLD_MINUTES: '5' }).BOOKING_HOLD_MINUTES).toBe(5);
    expect(() => loadEnv({ ...valid, BOOKING_HOLD_MINUTES: '120' })).toThrow(
      /BOOKING_HOLD_MINUTES/,
    );
  });

  it('takes a webhook secret only with Razorpay keys, and a long cron secret', () => {
    expect(() => loadEnv({ ...valid, RAZORPAY_WEBHOOK_SECRET: 'whsec' })).toThrow(
      /RAZORPAY_WEBHOOK_SECRET/,
    );
    expect(() => loadEnv({ ...valid, CRON_SECRET: 'short' })).toThrow(/CRON_SECRET/);
    expect(loadEnv({ ...valid, CRON_SECRET: 'x'.repeat(32) }).CRON_SECRET).toHaveLength(32);
  });
});

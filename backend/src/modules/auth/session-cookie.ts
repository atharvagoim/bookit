import type { Request, Response } from 'express';

const NAME = 'bookit_refresh';
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

/**
 * The refresh token lives in a cookie that page scripts cannot read, is sent only to the auth
 * routes, and never with a request another site started. Secure whenever the page is https,
 * including behind a proxy or tunnel that says so.
 */
const options = (req: Request) => ({
  httpOnly: true,
  sameSite: 'strict' as const,
  path: '/api/auth',
  secure:
    req.secure || req.get('x-forwarded-proto') === 'https' || process.env.NODE_ENV === 'production',
});

export const setRefreshCookie = (req: Request, res: Response, token: string) => {
  res.cookie(NAME, token, { ...options(req), maxAge: THIRTY_DAYS });
};

export const clearRefreshCookie = (req: Request, res: Response) => {
  res.clearCookie(NAME, options(req));
};

export function readRefreshCookie(req: Request): string | undefined {
  const pair = req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${NAME}=`));
  const value = pair?.slice(NAME.length + 1);
  if (!value) return undefined;
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

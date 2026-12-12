import type { RequestHandler } from 'express';
import type { Database } from '../db/client.js';
import type { TokenVerifier } from '../modules/auth/token-verifier.js';
import type { UserLookup } from '../modules/users/user-cache.js';
import { findUserById, type AuthenticatedUser } from '../modules/users/users.repository.js';
import { forbidden, unauthorized } from '../shared/errors.js';

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthenticatedUser;
  }
}

/** Verifies the bearer token, then loads the role from the database (never from the client). */
export function authenticate(
  verifier: TokenVerifier,
  db: Database,
  lookup: UserLookup = (userId) => findUserById(db, userId),
): RequestHandler {
  return async (req, _res, next) => {
    const [scheme, token] = req.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) throw unauthorized();
    const { userId } = await verifier.verify(token);
    const user = await lookup(userId);
    if (!user) throw unauthorized('INVALID_TOKEN', 'Invalid access token');
    req.user = user;
    next();
  };
}

export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (req.user?.role !== 'admin') throw forbidden('Administrator access required');
  next();
};

/** For handlers mounted behind `authenticate`. */
export function currentUser(req: { user?: AuthenticatedUser }): AuthenticatedUser {
  if (!req.user) throw unauthorized();
  return req.user;
}

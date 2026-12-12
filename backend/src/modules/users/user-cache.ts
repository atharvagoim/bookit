import type { Database } from '../../db/client.js';
import { findUserById, type AuthenticatedUser } from './users.repository.js';

export type UserLookup = (userId: string) => Promise<AuthenticatedUser | undefined>;

const MAX_ENTRIES = 20_000;

/**
 * Saves the account query that every request would otherwise make. Kept in this process only and
 * only for a few seconds. Admins are never remembered, so taking the role away works at once.
 */
export function cachedUserLookup(db: Database, ttlSeconds: number, now: () => number): UserLookup {
  if (ttlSeconds <= 0) return (userId) => findUserById(db, userId);
  const entries = new Map<string, { user: AuthenticatedUser; expiresAt: number }>();

  return async (userId) => {
    const entry = entries.get(userId);
    if (entry && entry.expiresAt > now()) return { ...entry.user };

    const user = await findUserById(db, userId);
    entries.delete(userId);
    if (user?.role === 'customer') {
      // Oldest first out: a Map keeps insertion order.
      if (entries.size >= MAX_ENTRIES) entries.delete(entries.keys().next().value!);
      entries.set(userId, { user, expiresAt: now() + ttlSeconds * 1000 });
    }
    return user;
  };
}

import { eq } from 'drizzle-orm';
import express, { type RequestHandler } from 'express';
import type { Database } from '../../db/client.js';
import { avatars } from '../../db/schema.js';
import { AppError, notFound, PG_UNDEFINED_TABLE, pgErrorCode } from '../../shared/errors.js';
import { parseId } from '../../shared/validation.js';
import { pictureOf, TYPES } from '../events/covers.js';
import type { AuthenticatedUser } from './users.repository.js';

/** A cropped square for a small circle needs far less than a cover. */
export const avatarBody = express.raw({ type: Object.keys(TYPES), limit: 1024 * 1024 });

/**
 * The account with its photo's address, which changes with every upload. A failure here leaves
 * the photo off rather than stopping anyone signing in.
 */
export async function withAvatar(
  db: Database,
  user: AuthenticatedUser,
): Promise<AuthenticatedUser & { avatar?: string }> {
  try {
    const [row] = await db
      .select({ updatedAt: avatars.updatedAt })
      .from(avatars)
      .where(eq(avatars.userId, user.id));
    if (!row) return user;
    return { ...user, avatar: `/api/auth/account/avatar/${user.id}?v=${row.updatedAt.getTime()}` };
  } catch {
    return user;
  }
}

export async function saveAvatar(
  db: Database,
  userId: string,
  req: Parameters<typeof pictureOf>[0],
) {
  const picture = { ...pictureOf(req), updatedAt: new Date() };
  try {
    await db
      .insert(avatars)
      .values({ userId, ...picture })
      .onConflictDoUpdate({ target: avatars.userId, set: picture });
  } catch (error) {
    // The code is here but its migration has not been run yet.
    if (pgErrorCode(error) !== PG_UNDEFINED_TABLE) throw error;
    throw new AppError(503, 'PHOTOS_NOT_READY', 'Profile photos are not switched on yet');
  }
}

export const removeAvatar = (db: Database, userId: string) =>
  db.delete(avatars).where(eq(avatars.userId, userId));

/** Served without a token, as an <img> cannot send one; the account's id is not guessable. */
export function getAvatar(db: Database): RequestHandler {
  return async (req, res) => {
    const [avatar] = await db
      .select()
      .from(avatars)
      .where(eq(avatars.userId, parseId(req.params.id, 'Photo')));
    if (!avatar) throw notFound('Photo');
    res.set({
      'Content-Type': avatar.contentType,
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': req.query.v ? 'private, max-age=31536000, immutable' : 'no-cache',
    });
    res.end(avatar.data);
  };
}

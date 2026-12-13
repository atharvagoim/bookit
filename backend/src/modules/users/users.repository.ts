import { eq } from 'drizzle-orm';
import type { Executor } from '../../db/client.js';
import { profiles } from '../../db/schema.js';
import { isDemo } from '../auth/demo.js';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: 'customer' | 'admin';
  /** One of the shared demo accounts, which cannot change themselves or the events. */
  demo?: true;
}

export async function findUserById(
  db: Executor,
  id: string,
): Promise<AuthenticatedUser | undefined> {
  const [user] = await db
    .select({ id: profiles.id, name: profiles.name, email: profiles.email, role: profiles.role })
    .from(profiles)
    .where(eq(profiles.id, id))
    .limit(1);
  return user && isDemo(user.email) ? { ...user, demo: true } : user;
}

import type { Database } from '../../db/client.js';
import { removeAvatar, saveAvatar, withAvatar } from '../users/avatars.js';
import { AppError, notFound } from '../../shared/errors.js';
import { findUserById } from '../users/users.repository.js';
import { DEMO } from './demo.js';
import type { AuthProvider, Credentials, Session } from './auth.provider.js';

/** A wrong current password is a mistake in a form, not an ended session, so not a 401. */
async function checkingPassword<T>(change: Promise<T>): Promise<T> {
  try {
    return await change;
  } catch (error) {
    if (error instanceof AppError && error.code === 'INVALID_CREDENTIALS') {
      throw new AppError(400, 'WRONG_PASSWORD', 'That is not your current password');
    }
    throw error;
  }
}

export class AuthService {
  constructor(
    private readonly provider: AuthProvider,
    private readonly db: Database,
    private readonly demoPassword?: string,
  ) {}

  get hasDemo() {
    return Boolean(this.demoPassword);
  }

  async demo(role: keyof typeof DEMO) {
    if (!this.demoPassword) throw notFound('Demo account');
    return this.login({ email: DEMO[role].email, password: this.demoPassword });
  }

  async register(input: Credentials & { name: string; age?: number }) {
    const { session } = await this.provider.signUp(input);
    if (!session) return { requiresEmailConfirmation: true as const };
    return { requiresEmailConfirmation: false as const, ...(await this.withProfile(session)) };
  }

  async login(input: Credentials) {
    return this.withProfile(await this.provider.signIn(input));
  }

  async refresh(refreshToken: string) {
    return this.withProfile(await this.provider.refresh(refreshToken));
  }

  logout(refreshToken: string) {
    return this.provider.signOut(refreshToken);
  }

  async rename(userId: string, accessToken: string, name: string) {
    await this.provider.rename(accessToken, name);
    return { user: await this.account(userId) };
  }

  async setPhoto(userId: string, upload: Parameters<typeof saveAvatar>[2]) {
    await saveAvatar(this.db, userId, upload);
    return { user: await this.account(userId) };
  }

  async removePhoto(userId: string) {
    await removeAvatar(this.db, userId);
    return { user: await this.account(userId) };
  }

  async account(userId: string) {
    const user = await findUserById(this.db, userId);
    return user && withAvatar(this.db, user);
  }

  async changeEmail(current: Credentials, email: string) {
    const { session, pending } = await checkingPassword(this.provider.changeEmail(current, email));
    return { pending, ...(await this.withProfile(session)) };
  }

  async changePassword(current: Credentials, password: string) {
    return this.withProfile(
      await checkingPassword(this.provider.changePassword(current, password)),
    );
  }

  signOutEverywhere(accessToken: string) {
    return this.provider.signOutEverywhere(accessToken);
  }

  private async withProfile({ userId, accessToken, expiresAt, refreshToken }: Session) {
    const user = await findUserById(this.db, userId);
    if (!user) throw new AppError(500, 'PROFILE_MISSING', 'Your account is not fully set up');
    return { accessToken, expiresAt, refreshToken, user: await withAvatar(this.db, user) };
  }
}

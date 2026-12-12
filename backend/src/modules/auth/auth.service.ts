import type { Database } from '../../db/client.js';
import { AppError } from '../../shared/errors.js';
import { findUserById } from '../users/users.repository.js';
import type { AuthProvider, Credentials, Session } from './auth.provider.js';

export class AuthService {
  constructor(
    private readonly provider: AuthProvider,
    private readonly db: Database,
  ) {}

  async register(input: Credentials & { name: string }) {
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

  private async withProfile({ userId, accessToken, expiresAt, refreshToken }: Session) {
    const user = await findUserById(this.db, userId);
    if (!user) throw new AppError(500, 'PROFILE_MISSING', 'Your account is not fully set up');
    return { accessToken, expiresAt, refreshToken, user };
  }
}

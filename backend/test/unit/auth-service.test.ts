import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Database } from '../../src/db/client.js';
import type { AuthProvider, Session } from '../../src/modules/auth/auth.provider.js';
import { AuthService } from '../../src/modules/auth/auth.service.js';
import * as users from '../../src/modules/users/users.repository.js';

vi.mock('../../src/modules/users/users.repository.js');

const db = {} as Database;
const session: Session = {
  userId: 'u1',
  accessToken: 'token',
  expiresAt: 1_900_000_000,
  refreshToken: 'refresh',
};
const credentials = { email: 'a@example.com', password: 'password123' };
const profile = { id: 'u1', name: 'Asha', email: 'a@example.com', role: 'customer' as const };

function service(provider: Partial<AuthProvider>) {
  return new AuthService(provider as AuthProvider, db);
}

beforeEach(() => vi.mocked(users.findUserById).mockReset());

describe('AuthService', () => {
  it('asks the user to confirm their email when sign-up returns no session', async () => {
    const signUp = vi.fn().mockResolvedValue({ session: null });
    const result = await service({ signUp }).register({ name: 'Asha', ...credentials });
    expect(result).toEqual({ requiresEmailConfirmation: true });
    expect(users.findUserById).not.toHaveBeenCalled();
  });

  it('returns the session and profile after sign-up with a session', async () => {
    vi.mocked(users.findUserById).mockResolvedValue(profile);
    const signUp = vi.fn().mockResolvedValue({ session });
    const result = await service({ signUp }).register({ name: 'Asha', ...credentials });
    expect(result).toEqual({
      requiresEmailConfirmation: false,
      accessToken: 'token',
      expiresAt: session.expiresAt,
      refreshToken: 'refresh',
      user: profile,
    });
  });

  it('fails with PROFILE_MISSING when an authenticated user has no profile row', async () => {
    vi.mocked(users.findUserById).mockResolvedValue(undefined);
    const signIn = vi.fn().mockResolvedValue(session);
    await expect(service({ signIn }).login(credentials)).rejects.toMatchObject({
      status: 500,
      code: 'PROFILE_MISSING',
    });
  });
});

import { createClient, type AuthError, type SupabaseClient } from '@supabase/supabase-js';
import { AppError, conflict, unauthorized } from '../../shared/errors.js';
import type { AuthProvider, Credentials, Session } from './auth.provider.js';

type SupabaseSession = {
  access_token: string;
  expires_at?: number;
  refresh_token: string;
  user: { id: string };
};

export const emailTaken = () =>
  conflict('EMAIL_TAKEN', 'An account with this email already exists');
export const invalidCredentials = () =>
  unauthorized('INVALID_CREDENTIALS', 'Invalid email or password');

export const sessionExpired = () =>
  unauthorized('SESSION_EXPIRED', 'Your session has ended. Sign in again');

const toSession = (session: SupabaseSession): Session => ({
  userId: session.user.id,
  accessToken: session.access_token,
  expiresAt: session.expires_at ?? Math.floor(Date.now() / 1000) + 3600,
  refreshToken: session.refresh_token,
});

function translate(error: AuthError): AppError {
  if (error.code === 'user_already_exists' || error.code === 'email_exists') return emailTaken();
  if (error.code === 'invalid_credentials') return invalidCredentials();
  if (error.code === 'email_not_confirmed') {
    return unauthorized('EMAIL_NOT_CONFIRMED', 'Confirm your email address before signing in');
  }
  if (error.code === 'weak_password') {
    return new AppError(400, 'WEAK_PASSWORD', 'Choose a stronger password');
  }
  if (error.code === 'same_password') {
    return new AppError(400, 'SAME_PASSWORD', 'Choose a password you are not using now');
  }
  if (error.status === 429) {
    return new AppError(429, 'RATE_LIMITED', 'Too many attempts. Try again shortly');
  }
  return new AppError(502, 'AUTH_PROVIDER_ERROR', 'The authentication service is unavailable');
}

/** Uses only the publishable (anon) key; the service-role key is never needed. */
export class SupabaseAuthProvider implements AuthProvider {
  constructor(private readonly createAuthClient: () => SupabaseClient) {}

  static fromConfig(url: string, publishableKey: string): SupabaseAuthProvider {
    // A fresh stateless client per call, so one user's session can never leak into another's.
    return new SupabaseAuthProvider(() =>
      createClient(url, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      }),
    );
  }

  async signUp({ name, email, password, age }: Credentials & { name: string; age?: number }) {
    const { data, error } = await this.createAuthClient().auth.signUp({
      email,
      password,
      options: { data: { name, age } },
    });
    if (error) throw translate(error);
    // With email confirmation on, Supabase hides duplicates behind a user with no identities.
    if (data.user && data.user.identities?.length === 0) throw emailTaken();
    return { session: data.session ? toSession(data.session) : null };
  }

  async signIn({ email, password }: Credentials) {
    const { data, error } = await this.createAuthClient().auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw translate(error);
    return toSession(data.session);
  }

  async refresh(refreshToken: string) {
    const { data, error } = await this.createAuthClient().auth.refreshSession({
      refresh_token: refreshToken,
    });
    if (error) {
      // A refused token means the session is over; an outage or rate limit does not.
      const refused = error.status !== undefined && error.status < 500 && error.status !== 429;
      throw refused ? sessionExpired() : translate(error);
    }
    if (!data.session) throw sessionExpired();
    return toSession(data.session);
  }

  async signOut(refreshToken: string) {
    // The client holds no session between calls, so load it before revoking it.
    const client = this.createAuthClient();
    const { error } = await client.auth.refreshSession({ refresh_token: refreshToken });
    if (!error) await client.auth.signOut({ scope: 'local' });
  }

  async rename(accessToken: string, name: string) {
    const client = await this.signedInClient(accessToken);
    const { error } = await client.auth.updateUser({ data: { name } });
    if (error) throw translate(error);
  }

  async changeEmail(current: Credentials, email: string) {
    const { client, session } = await this.freshSignIn(current);
    const { data, error } = await client.auth.updateUser({ email });
    if (error) throw translate(error);
    return { session, pending: data.user.email?.toLowerCase() !== email };
  }

  async changePassword(current: Credentials, password: string) {
    const { client, session } = await this.freshSignIn(current);
    const { error } = await client.auth.updateUser({ password });
    if (error) throw translate(error);
    const others = await client.auth.signOut({ scope: 'others' });
    if (others.error) throw translate(others.error);
    return session;
  }

  async signOutEverywhere(accessToken: string) {
    const client = await this.signedInClient(accessToken);
    const { error } = await client.auth.signOut({ scope: 'global' });
    if (error) throw translate(error);
  }

  /** Changing how you sign in takes the current password, so it starts by signing in. */
  private async freshSignIn(current: Credentials) {
    const client = this.createAuthClient();
    const { data, error } = await client.auth.signInWithPassword(current);
    if (error) throw translate(error);
    return { client, session: toSession(data.session) };
  }

  /** A client acting as the caller. The token was checked already, so it is never refreshed. */
  private async signedInClient(accessToken: string) {
    const client = this.createAuthClient();
    const { error } = await client.auth.setSession({
      access_token: accessToken,
      refresh_token: 'not-used',
    });
    if (error) throw translate(error);
    return client;
  }
}

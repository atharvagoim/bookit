import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';
import type pg from 'pg';
import type { AuthProvider, Session } from '../../src/modules/auth/auth.provider.js';
import {
  emailTaken,
  invalidCredentials,
  sessionExpired,
} from '../../src/modules/auth/supabase-auth.provider.js';

export const TEST_SUPABASE_URL = 'http://supabase.test';
export const TEST_JWT_SECRET = 'local-test-secret-which-is-not-used-anywhere-else';

export function signToken(
  userId: string,
  {
    secret = TEST_JWT_SECRET,
    expiresIn = 3600,
    issuer = `${TEST_SUPABASE_URL}/auth/v1`,
    audience = 'authenticated',
  } = {},
) {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuer(issuer)
    .setAudience(audience)
    .setExpirationTime(Math.floor(Date.now() / 1000) + expiresIn)
    .sign(new TextEncoder().encode(secret));
}

const REFRESH_KEY = new TextEncoder().encode('local-test-refresh-key-not-used-anywhere-else');

const hash = (password: string, salt = randomBytes(16).toString('hex')) =>
  `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;

/** Test-only stand-in for Supabase Auth, backed by the stub auth.users table. */
export class LocalAuthProvider implements AuthProvider {
  constructor(private readonly owner: pg.Pool) {}

  async signUp({
    name,
    email,
    password,
    age,
  }: {
    name: string;
    email: string;
    password: string;
    age?: number;
  }) {
    const id = randomUUID();
    const result = await this.owner.query(
      `INSERT INTO auth.users (id, email, raw_user_meta_data, encrypted_password)
       VALUES ($1, $2, $3, $4) ON CONFLICT (email) DO NOTHING`,
      [id, email, { name, age }, hash(password)],
    );
    if (result.rowCount === 0) throw emailTaken();
    return { session: await this.session(id) };
  }

  async signIn({ email, password }: { email: string; password: string }) {
    const { rows } = await this.owner.query(
      'SELECT id, encrypted_password FROM auth.users WHERE email = $1',
      [email],
    );
    const user = rows[0];
    if (!user?.encrypted_password) throw invalidCredentials();
    const [salt] = String(user.encrypted_password).split(':');
    const matches = timingSafeEqual(
      Buffer.from(hash(password, salt)),
      Buffer.from(user.encrypted_password),
    );
    if (!matches) throw invalidCredentials();
    return this.session(user.id);
  }

  async refresh(refreshToken: string) {
    try {
      const { payload } = await jwtVerify(refreshToken, REFRESH_KEY, { algorithms: ['HS256'] });
      if (this.signedOut.has(refreshToken)) throw new Error('signed out');
      if (payload.round !== this.round(payload.sub!)) throw new Error('signed out everywhere');
      return await this.session(payload.sub!);
    } catch {
      throw sessionExpired();
    }
  }

  async signOut(refreshToken: string) {
    this.signedOut.add(refreshToken);
  }

  async rename(accessToken: string, name: string) {
    await this.owner.query(
      'UPDATE auth.users SET raw_user_meta_data = raw_user_meta_data || $2 WHERE id = $1',
      [await this.userOf(accessToken), { name }],
    );
  }

  async changeEmail(current: { email: string; password: string }, email: string) {
    const { userId } = await this.signIn(current);
    const taken = await this.owner.query('SELECT 1 FROM auth.users WHERE email = $1', [email]);
    if (taken.rowCount) throw emailTaken();
    await this.owner.query('UPDATE auth.users SET email = $2 WHERE id = $1', [userId, email]);
    return { session: await this.session(userId), pending: false };
  }

  async changePassword(current: { email: string; password: string }, password: string) {
    const { userId } = await this.signIn(current);
    await this.owner.query('UPDATE auth.users SET encrypted_password = $2 WHERE id = $1', [
      userId,
      hash(password),
    ]);
    this.endSessions(userId);
    return this.session(userId);
  }

  async signOutEverywhere(accessToken: string) {
    this.endSessions(await this.userOf(accessToken));
  }

  private readonly signedOut = new Set<string>();
  /** Refresh tokens carry the round they were made in; ending it voids them all. */
  private readonly rounds = new Map<string, number>();
  private round = (userId: string) => this.rounds.get(userId) ?? 0;
  private endSessions = (userId: string) => this.rounds.set(userId, this.round(userId) + 1);

  private async userOf(accessToken: string) {
    const { payload } = await jwtVerify(accessToken, new TextEncoder().encode(TEST_JWT_SECRET));
    return payload.sub!;
  }

  private async session(userId: string): Promise<Session> {
    return {
      userId,
      accessToken: await signToken(userId),
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      refreshToken: await new SignJWT({ round: this.round(userId) })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(userId)
        .setJti(randomUUID())
        .setExpirationTime('30d')
        .sign(REFRESH_KEY),
    };
  }
}

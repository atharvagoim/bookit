export interface Credentials {
  email: string;
  password: string;
}

export interface Session {
  userId: string;
  accessToken: string;
  /** Unix time in seconds. */
  expiresAt: number;
  /** Long-lived and single-use: each refresh returns a new one. */
  refreshToken: string;
}

/**
 * The identity operations this application needs. Production uses Supabase Auth;
 * tests substitute a local implementation.
 */
export interface AuthProvider {
  /** Returns a null session when the account still needs email confirmation. */
  signUp(input: Credentials & { name: string }): Promise<{ session: Session | null }>;
  signIn(input: Credentials): Promise<Session>;
  refresh(refreshToken: string): Promise<Session>;
  signOut(refreshToken: string): Promise<void>;
}

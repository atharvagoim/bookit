import { apiBase } from './base';
import { sessionStore } from './session-store';

const BASE_URL = apiBase(import.meta.env.VITE_API_URL, window.location.hostname);

interface FieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }

  get fieldErrors(): FieldError[] {
    return this.code === 'VALIDATION_ERROR' ? (this.details as FieldError[]) : [];
  }
}

/** Renew this long before expiry, so a request never leaves with a token about to die. */
const EARLY_SECONDS = 60;
let renewing: Promise<boolean> | null = null;

async function fetchSession(): Promise<boolean> {
  try {
    const response = await fetch(`${BASE_URL}/api/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    // Only a refusal ends the session. An outage keeps it for the next try.
    if (response.status === 401) sessionStore.set(null);
    if (!response.ok) return false;
    sessionStore.set((await response.json()).data);
    return true;
  } catch {
    return false;
  }
}

/** Asks for a new access token. Requests made together share one attempt. */
export const renewSession = () =>
  (renewing ??= fetchSession().finally(() => {
    renewing = null;
  }));

/** The full address of something the API serves, such as an uploaded cover. */
export const apiUrl = (path: string) => `${BASE_URL}${path}`;

export async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    /** A file, sent as it is rather than as JSON. */
    file?: Blob;
    headers?: Record<string, string>;
  } = {},
  retried = false,
): Promise<T> {
  const renewable = !path.startsWith('/api/auth/login') && sessionStore.remembered();
  const expiresAt = sessionStore.get()?.expiresAt;
  if (renewable && expiresAt && expiresAt - Date.now() / 1000 < EARLY_SECONDS) await renewSession();

  const token = sessionStore.get()?.accessToken;
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      // Carries the refresh cookie on sign in and sign out.
      credentials: 'include',
      headers: {
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(options.file ? { 'Content-Type': options.file.type } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
      body: options.file ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Check your connection.');
  }

  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    // A rejected token is renewed once and the request repeated; otherwise the session is over.
    if (response.status === 401 && token) {
      if (!renewable || retried) sessionStore.set(null);
      else if (await renewSession()) return request<T>(path, options, true);
    }
    throw new ApiError(
      response.status,
      payload?.error?.code ?? 'UNKNOWN',
      payload?.error?.message ?? 'The request failed. Please try again.',
      payload?.error?.details,
    );
  }
  return payload as T;
}

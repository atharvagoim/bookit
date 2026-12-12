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

export async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<T> {
  const token = sessionStore.get()?.accessToken;
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Check your connection.');
  }

  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    // An authenticated call rejected as 401 means the session is no longer usable.
    if (response.status === 401 && token) sessionStore.set(null);
    throw new ApiError(
      response.status,
      payload?.error?.code ?? 'UNKNOWN',
      payload?.error?.message ?? 'The request failed. Please try again.',
      payload?.error?.details,
    );
  }
  return payload as T;
}

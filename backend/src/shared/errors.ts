export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const validationError = (details: unknown) =>
  new AppError(400, 'VALIDATION_ERROR', 'Some fields are invalid', details);
export const unauthorized = (code = 'UNAUTHENTICATED', message = 'Authentication required') =>
  new AppError(401, code, message);
export const forbidden = (message = 'You do not have permission to do that') =>
  new AppError(403, 'FORBIDDEN', message);
export const demoOnly = () =>
  new AppError(403, 'DEMO_ACCOUNT', 'This is a shared demo account, so that cannot be changed');
export const notFound = (resource: string) =>
  new AppError(404, 'NOT_FOUND', `${resource} not found`);
export const conflict = (code: string, message: string, details?: unknown) =>
  new AppError(409, code, message, details);

/** PostgreSQL SQLSTATE of a driver error, looking through Drizzle's wrapper. */
export function pgErrorCode(error: unknown): string | undefined {
  let current = error;
  while (current instanceof Error) {
    const code = (current as Error & { code?: unknown }).code;
    if (typeof code === 'string') return code;
    current = current.cause;
  }
  return undefined;
}

/** Lock not available, or a statement cancelled for running too long. */
const PG_BUSY_CODES = new Set(['55P03', '57014']);

/** True when the request failed only because the system is loaded: retrying shortly can work. */
export function isBusy(error: unknown): boolean {
  if (PG_BUSY_CODES.has(pgErrorCode(error) ?? '')) return true;
  for (let current = error; current instanceof Error; current = current.cause) {
    // What node-postgres says when no pooled connection becomes free in time.
    if (
      /timeout exceeded when trying to connect|Connection terminated due to connection timeout/.test(
        current.message,
      )
    ) {
      return true;
    }
  }
  return false;
}

export const PG_UNIQUE_VIOLATION = '23505';
export const PG_UNDEFINED_TABLE = '42P01';
export const PG_FOREIGN_KEY_VIOLATION = '23503';

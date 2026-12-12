const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const LOCAL_ADDRESS = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/;

/**
 * The address API requests start with. "localhost" means the visitor's own machine, so a page
 * opened from anywhere else (a tunnel, a phone on the same network) asks its own server instead,
 * which passes /api on. That also keeps the request same-origin, so CORS does not apply.
 */
export function apiBase(configured: string | undefined, pageHost: string): string {
  const address = configured ?? 'http://localhost:4000';
  return LOCAL_ADDRESS.test(address) && !LOCAL_HOSTS.has(pageHost) ? '' : address;
}

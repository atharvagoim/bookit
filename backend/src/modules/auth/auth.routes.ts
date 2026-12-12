import { Router, type Request, type RequestHandler, type Response } from 'express';
import { AppError } from '../../shared/errors.js';
import { parse } from '../../shared/validation.js';
import type { AuthService } from './auth.service.js';
import { loginSchema, registerSchema } from './auth.validators.js';
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from './session-cookie.js';
import { sessionExpired } from './supabase-auth.provider.js';

/** The refresh token goes in the cookie only; the body never carries it. */
function sendSession<T extends { refreshToken: string }>(
  req: Request,
  res: Response,
  { refreshToken, ...body }: T,
  status = 200,
) {
  setRefreshCookie(req, res, refreshToken);
  res.status(status).json({ data: body });
}

export function authRoutes(
  service: AuthService,
  authenticate: RequestHandler,
  limiter: RequestHandler,
  refreshLimiter: RequestHandler,
): Router {
  // `authenticate` here must read the account afresh: this route answers "what is my role now?"
  const router = Router();

  router.post('/register', limiter, async (req, res) => {
    const result = await service.register(parse(registerSchema, req.body));
    if (result.requiresEmailConfirmation) return void res.status(201).json({ data: result });
    sendSession(req, res, result, 201);
  });

  router.post('/login', limiter, async (req, res) => {
    sendSession(req, res, await service.login(parse(loginSchema, req.body)));
  });

  router.post('/refresh', refreshLimiter, async (req, res) => {
    const token = readRefreshCookie(req);
    if (!token) throw sessionExpired();
    try {
      sendSession(req, res, await service.refresh(token));
    } catch (error) {
      // Only an ended session drops the cookie; an outage must not sign anyone out.
      if (error instanceof AppError && error.status === 401) clearRefreshCookie(req, res);
      throw error;
    }
  });

  router.post('/logout', refreshLimiter, async (req, res) => {
    const token = readRefreshCookie(req);
    clearRefreshCookie(req, res);
    if (token) await service.logout(token).catch(() => req.log.warn('Session not revoked'));
    res.status(204).end();
  });

  router.get('/me', authenticate, (req, res) => {
    res.json({ data: req.user });
  });

  return router;
}

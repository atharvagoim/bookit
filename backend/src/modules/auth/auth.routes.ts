import { Router, type Request, type RequestHandler, type Response } from 'express';
import { refuseDemo } from '../../middleware/authenticate.js';
import { AppError } from '../../shared/errors.js';
import { parse } from '../../shared/validation.js';
import { avatarBody } from '../users/avatars.js';
import type { AuthService } from './auth.service.js';
import {
  demoSchema,
  emailChangeSchema,
  loginSchema,
  passwordChangeSchema,
  registerSchema,
  renameSchema,
} from './auth.validators.js';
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
  photo: RequestHandler,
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

  router.get('/demo', (_req, res) => {
    res.json({ data: { available: service.hasDemo } });
  });

  router.post('/demo', limiter, async (req, res) => {
    sendSession(req, res, await service.demo(parse(demoSchema, req.body).role));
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

  // The account page. Each acts on whoever is signed in, never on an id from the request.
  const own = [limiter, authenticate, refuseDemo];
  const bearer = (req: Request) => req.get('authorization')!.slice('Bearer '.length);

  router.put('/account/name', ...own, async (req, res) => {
    const { name } = parse(renameSchema, req.body);
    res.json({ data: await service.rename(req.user!.id, bearer(req), name) });
  });

  router.put('/account/email', ...own, async (req, res) => {
    const { email, password } = parse(emailChangeSchema, req.body);
    sendSession(req, res, await service.changeEmail({ email: req.user!.email, password }, email));
  });

  router.put('/account/password', ...own, async (req, res) => {
    const { currentPassword, newPassword } = parse(passwordChangeSchema, req.body);
    const current = { email: req.user!.email, password: currentPassword };
    sendSession(req, res, await service.changePassword(current, newPassword));
  });

  router.post('/account/sign-out-everywhere', ...own, async (req, res) => {
    await service.signOutEverywhere(bearer(req));
    clearRefreshCookie(req, res);
    res.status(204).end();
  });

  router.get('/account/avatar/:id', photo);
  router.put('/account/avatar', ...own, avatarBody, async (req, res) => {
    res.json({ data: await service.setPhoto(req.user!.id, req) });
  });
  router.delete('/account/avatar', ...own, async (req, res) => {
    res.json({ data: await service.removePhoto(req.user!.id) });
  });

  router.get('/me', authenticate, async (req, res) => {
    res.json({ data: await service.account(req.user!.id) });
  });

  return router;
}

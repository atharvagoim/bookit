import { Router, type RequestHandler } from 'express';
import { parse } from '../../shared/validation.js';
import type { AuthService } from './auth.service.js';
import { loginSchema, registerSchema } from './auth.validators.js';

export function authRoutes(
  service: AuthService,
  authenticate: RequestHandler,
  limiter: RequestHandler,
): Router {
  // `authenticate` here must read the account afresh: this route answers "what is my role now?"
  const router = Router();

  router.post('/register', limiter, async (req, res) => {
    const result = await service.register(parse(registerSchema, req.body));
    res.status(201).json({ data: result });
  });

  router.post('/login', limiter, async (req, res) => {
    res.json({ data: await service.login(parse(loginSchema, req.body)) });
  });

  router.get('/me', authenticate, (req, res) => {
    res.json({ data: req.user });
  });

  return router;
}

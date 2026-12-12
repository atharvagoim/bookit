import { Router } from 'express';
import { notFound } from '../../shared/errors.js';
import { loadPolicies } from './knowledge.js';

/** Public: customers can read the policies before they sign up. */
export function policyRoutes() {
  const router = Router();
  router.get('/', (_req, res) => {
    res.json({
      data: loadPolicies().map(({ slug, title, summary }) => ({ slug, title, summary })),
    });
  });
  // The slug is only ever compared with the loaded documents, never used as a path.
  router.get('/:slug', (req, res) => {
    const policy = loadPolicies().find((p) => p.slug === req.params.slug);
    if (!policy) throw notFound('Policy');
    const { slug, title, summary, markdown } = policy;
    res.json({ data: { slug, title, summary, markdown } });
  });
  return router;
}

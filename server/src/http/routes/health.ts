import { Router } from 'express';

export const healthRouter = Router();

// The contract fixes this body exactly, so diagnostics live on another route.
healthRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

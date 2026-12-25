import { Router } from 'express';
import { isLeading } from '../../cricket/runner.ts';
import { getLastBall } from '../../db/balls.ts';
import { INSTANCE_ID } from '../../instance.ts';

export const healthRouter = Router();

// The contract fixes this body exactly, so diagnostics live on another route.
healthRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

healthRouter.get('/health/details', async (_req, res) => {
  // null when the database cannot be reached
  const lastBall = await getLastBall('demo').catch(() => null);
  res.json({
    instance: INSTANCE_ID,
    leader: isLeading(),
    uptimeSeconds: Math.round(process.uptime()),
    demoLastSeq: lastBall?.seq ?? null,
    demoLastBallAt: lastBall?.ts ?? null,
  });
});

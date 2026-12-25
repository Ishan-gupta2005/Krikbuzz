import { Router } from 'express';
import { z } from 'zod';
import { config } from '../../config.ts';
import { deleteSubscription, saveSubscription } from '../../db/pushSubscriptions.ts';
import { createSharedLimiter } from '../../realtime/sharedLimiter.ts';
import { HttpError } from '../middleware/error.ts';
import { loadMatch, matchOf } from '../middleware/match.ts';
import { enforceLimit } from '../middleware/rateLimit.ts';
import { parseBody } from '../validate.ts';

export const pushRouter = Router();

// The demo match loses a wicket about every 40 seconds, day and night. So alerts end by themselves.
const ALERT_MINUTES = 30;
const limiter = createSharedLimiter('push', 10, 60_000);

// The server sends requests to this address, so it must not be any address a visitor likes.
const PUSH_SERVICES = /^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)+(push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com))\//;
const endpoint = z.string().max(1000).regex(PUSH_SERVICES, 'not a known push service');
const key = z.string().regex(/^[\w-]{16,100}=*$/);
const subscriptionSchema = z.object({ endpoint, keys: z.object({ p256dh: key, auth: key }) });

// null means that this server has no keys, and the app hides the button.
pushRouter.get('/push/key', (_req, res) => {
  res.json({ key: config.vapidPublicKey ?? null });
});

pushRouter.post('/matches/:id/push', loadMatch, async (req, res) => {
  if (!config.vapidPublicKey) throw new HttpError(503, 'PUSH_OFF', 'Alerts are not set up on this server');
  await enforceLimit(limiter, String(req.ip), res, 'Too many requests.');
  const expiresAt = new Date(Date.now() + ALERT_MINUTES * 60_000);
  await saveSubscription(matchOf(res).id, parseBody(subscriptionSchema, req.body), expiresAt);
  res.status(201).json({ expiresAt });
});

pushRouter.delete('/matches/:id/push', loadMatch, async (req, res) => {
  const body = parseBody(z.object({ endpoint }), req.body);
  await deleteSubscription(matchOf(res).id, body.endpoint);
  res.status(204).end();
});

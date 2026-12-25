import { Router } from 'express';
import { z } from 'zod';
import { askTheMatch } from '../../ai/ask.ts';
import { createSharedLimiter } from '../../realtime/sharedLimiter.ts';
import { optionalAuth, type MaybeUser } from '../middleware/auth.ts';
import { loadMatch, matchOf } from '../middleware/match.ts';
import { enforceLimit } from '../middleware/rateLimit.ts';
import { parseBody } from '../validate.ts';

export const askRouter = Router();

const limiter = createSharedLimiter('ask', 10, 60_000);
const askSchema = z.object({ question: z.string().trim().min(1).max(300) });

askRouter.post('/matches/:id/ask', optionalAuth, loadMatch, async (req, res) => {
  const { question } = parseBody(askSchema, req.body);
  const user: MaybeUser = res.locals.user;
  await enforceLimit(limiter, user?.id ?? String(req.ip), res, 'You can ask 10 questions a minute.');
  res.json(await askTheMatch(matchOf(res), question));
});

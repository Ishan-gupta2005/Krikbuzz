import { Router } from 'express';
import { z } from 'zod';
import { insertPrediction, leaderboardEntryOf, listMyPredictions } from '../../db/predictions.ts';
import { getLeaderboard } from '../../predictions/service.ts';
import { optionalAuth, requireAuth, userOf, type MaybeUser } from '../middleware/auth.ts';
import { HttpError } from '../middleware/error.ts';
import { loadMatch, matchOf } from '../middleware/match.ts';
import { parseBody } from '../validate.ts';

export const predictionsRouter = Router();

const predictionSchema = z.object({
  innings: z.union([z.literal(1), z.literal(2)]),
  over: z.number().int().min(0).max(19),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

predictionsRouter.post('/matches/:id/predictions', requireAuth, loadMatch, async (req, res) => {
  const body = parseBody(predictionSchema, req.body);
  const result = await insertPrediction({ ...body, matchId: matchOf(res).id, userId: userOf(res).id });
  if (result === 'locked') throw new HttpError(409, 'PREDICTION_LOCKED', 'This over has already started');
  if (result === 'duplicate') throw new HttpError(409, 'ALREADY_PREDICTED', 'You already predicted this over');
  res.status(201).json({ prediction: result });
});

predictionsRouter.get('/matches/:id/predictions/me', requireAuth, loadMatch, async (_req, res) => {
  res.json({ predictions: await listMyPredictions(matchOf(res).id, userOf(res).id) });
});

predictionsRouter.get('/matches/:id/leaderboard', optionalAuth, loadMatch, async (_req, res) => {
  const matchId = matchOf(res).id;
  const user: MaybeUser = res.locals.user;
  const leaderboard = await getLeaderboard(matchId);
  res.json({ leaderboard, me: user ? await leaderboardEntryOf(matchId, user.id) : null });
});

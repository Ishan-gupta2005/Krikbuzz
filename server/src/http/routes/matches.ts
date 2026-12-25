import { Router } from 'express';
import { z } from 'zod';
import { buildScorecard } from '../../../../shared/reducer.ts';
import { getBallsSince, getCycleBalls } from '../../db/balls.ts';
import { listMatches, withLastBall } from '../../db/matches.ts';
import { listSummaries } from '../../db/summaries.ts';
import { HttpError } from '../middleware/error.ts';
import { loadMatch, matchOf } from '../middleware/match.ts';

export const matchesRouter = Router();

matchesRouter.get('/matches', async (_req, res) => {
  const matches = await listMatches();
  res.json({ matches: await Promise.all(matches.map(withLastBall)) });
});

matchesRouter.get('/matches/:id', loadMatch, async (_req, res) => {
  res.json({ match: await withLastBall(matchOf(res)) });
});

// Without `since`, every stored ball is returned.
const sinceSchema = z.coerce.number().int().min(0).default(0);

matchesRouter.get('/matches/:id/balls', loadMatch, async (req, res) => {
  const since = sinceSchema.safeParse(req.query.since);
  if (!since.success) throw new HttpError(400, 'BAD_SINCE', '"since" must be a whole number, 0 or more');
  res.json({ balls: await getBallsSince(matchOf(res).id, since.data) });
});

matchesRouter.get('/matches/:id/summaries', loadMatch, async (_req, res) => {
  res.json({ summaries: await listSummaries(matchOf(res).id) });
});

matchesRouter.get('/matches/:id/scorecard', loadMatch, async (_req, res) => {
  const { id, cycle } = matchOf(res);
  const balls = await getCycleBalls(id, cycle);
  res.json({ cycle, lastSeq: balls.at(-1)?.seq ?? 0, innings: buildScorecard(balls) });
});

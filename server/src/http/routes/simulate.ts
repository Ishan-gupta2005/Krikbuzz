import { Router } from 'express';
import { z } from 'zod';
import { config } from '../../config.ts';
import { DEMO_ID } from '../../cricket/engine.ts';
import {
  createMatchIfMissing, deleteOldMatches, getMatch, listMatches, setCycle, setStatus, withLastBall,
} from '../../db/matches.ts';
import { sendCommand } from '../../realtime/bus.ts';
import { requireAdmin, requireAuth } from '../middleware/auth.ts';
import { HttpError } from '../middleware/error.ts';
import { parseBody } from '../validate.ts';

export const simulateRouter = Router();

const MAX_SIMULATED = 3;
const MATCHES_KEPT = 10;

const bodySchema = z.object({
  action: z.enum(['start', 'restart', 'stop']).default('start'),
  intervalMs: z.number().optional(),
});
const matchIdSchema = z.string().regex(/^[a-z0-9-]{1,40}$/);

simulateRouter.post('/matches/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
  const { action, intervalMs } = parseBody(bodySchema, req.body);
  const matchId = String(req.params.id);

  if (matchId === DEMO_ID) {
    // The admin login is public, so nobody may stop or slow down the demo match.
    if (action !== 'start') throw new HttpError(409, 'DEMO_ALWAYS_LIVE', 'The demo match is always live');
  } else if (action === 'stop') {
    await stopMatch(matchId);
  } else {
    await startMatch(matchId, action === 'restart', clampInterval(intervalMs));
  }
  const match = await getMatch(matchId);
  res.json({ match: match && (await withLastBall(match)) });
});

function clampInterval(intervalMs = config.simIntervalMs): number {
  return Math.min(3000, Math.max(500, intervalMs));
}

async function stopMatch(matchId: string): Promise<void> {
  const match = await getMatch(matchId);
  if (!match) throw new HttpError(404, 'MATCH_NOT_FOUND', 'Match not found');
  if (match.status === 'live') await setStatus(matchId, 'stopped');
  sendCommand({ type: 'stop', matchId });
}

// Creates the match if it is new, continues it if it was stopped, and plays it again from the
// start if it is finished or a restart was asked for.
async function startMatch(matchId: string, restart: boolean, intervalMs: number): Promise<void> {
  if (!matchIdSchema.safeParse(matchId).success) {
    throw new HttpError(400, 'BAD_MATCH_ID', 'Use up to 40 lower-case letters, digits and dashes');
  }
  const matches = await listMatches();
  const existing = matches.find((match) => match.id === matchId);
  if (existing?.status === 'live' && !restart) return;
  const othersLive = matches.filter((match) => match.status === 'live' && match.id !== DEMO_ID && match.id !== matchId);
  if (othersLive.length >= MAX_SIMULATED) {
    throw new HttpError(409, 'TOO_MANY_MATCHES', `At most ${MAX_SIMULATED} simulated matches can run at once`);
  }

  await createMatchIfMissing(matchId, `Simulated match: ${matchId}`);
  if (existing && (restart || existing.status === 'finished')) await setCycle(matchId, existing.cycle + 1);
  await setStatus(matchId, 'live');
  sendCommand({ type: 'start', matchId, intervalMs }); // the leading instance plays it
  await deleteOldMatches(MATCHES_KEPT);
}

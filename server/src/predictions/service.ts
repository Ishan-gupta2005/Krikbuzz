import type { InningsCard, LeaderboardEntry } from '../../../shared/types.ts';
import { isInningsOver } from '../../../shared/reducer.ts';
import { oversWithUnscoredPredictions, savePoints, topOfLeaderboard } from '../db/predictions.ts';
import { publish } from '../realtime/bus.ts';
import { BUCKETS, pointsFor } from './scoring.ts';

export function isOverFinished(card: InningsCard, over: number): boolean {
  return card.legalBalls >= (over + 1) * 6 || isInningsOver(card);
}

// Scores every finished over that still has open predictions, not only the last one. If the
// server stopped before it could score an over, the next call catches up.
export async function scoreFinishedOvers(matchId: string, cycle: number, innings: InningsCard[]): Promise<void> {
  const open = await oversWithUnscoredPredictions(matchId, cycle);
  let scored = false;
  for (const { innings: number, over } of open) {
    const card = innings[number - 1];
    if (!card || !isOverFinished(card, over)) continue;
    // No runs recorded means the innings ended before this over. Nobody gets points for it.
    const runs = card.runsPerOver[over] ?? null;
    for (const bucket of BUCKETS) {
      const points = runs === null ? 0 : pointsFor(bucket, runs);
      await savePoints({ matchId, cycle, innings: number, over, runs }, bucket, points);
    }
    scored = true;
  }
  if (scored) publish(matchId, { type: 'leaderboard', top: await refreshLeaderboard(matchId) });
}

// --- Leaderboard cache: at most one query every 2 seconds per match, however many fans ask ---

const CACHE_MS = 2000;
const cache = new Map<string, { at: number; top: Promise<LeaderboardEntry[]> }>();

export function getLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
  const cached = cache.get(matchId);
  return cached && Date.now() - cached.at < CACHE_MS ? cached.top : refreshLeaderboard(matchId);
}

// Stores the promise, not the result, so requests that arrive during the query share it.
function refreshLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
  const top = topOfLeaderboard(matchId);
  cache.set(matchId, { at: Date.now(), top });
  top.catch(() => cache.delete(matchId)); // do not keep a failure
  return top;
}

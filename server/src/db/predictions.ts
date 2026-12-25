import type { Bucket, InningsNumber, LeaderboardEntry, Prediction } from '../../../shared/types.ts';
import { pool } from './pool.ts';

const COLUMNS = 'id, cycle, innings, over, bucket, actual_runs AS "actualRuns", points, created_at AS "createdAt"';
const UNIQUE_VIOLATION = '23505';

export interface NewPrediction {
  matchId: string;
  userId: string;
  innings: InningsNumber;
  over: number;
  bucket: Bucket;
}

// Checking the lock and inserting are one statement, so nothing can happen in between.
// The over is locked once any ball of it, or of a later over, is stored.
export async function insertPrediction(p: NewPrediction): Promise<Prediction | 'locked' | 'duplicate'> {
  try {
    const result = await pool.query<Prediction>(
      `INSERT INTO predictions (match_id, cycle, innings, over, user_id, bucket)
       SELECT m.id, m.cycle, $2::smallint, $3::smallint, $4, $5
       FROM matches m
       WHERE m.id = $1 AND NOT EXISTS (
         SELECT 1 FROM balls b
         WHERE b.match_id = m.id AND b.cycle = m.cycle AND (b.innings, b.over) >= ($2::smallint, $3::smallint)
       )
       RETURNING ${COLUMNS}`,
      [p.matchId, p.innings, p.over, p.userId, p.bucket],
    );
    return result.rows[0] ?? 'locked';
  } catch (err) {
    if ((err as { code?: string }).code === UNIQUE_VIOLATION) return 'duplicate';
    throw err;
  }
}

export async function listMyPredictions(matchId: string, userId: string): Promise<Prediction[]> {
  const result = await pool.query<Prediction>(
    `SELECT ${COLUMNS} FROM predictions WHERE match_id = $1 AND user_id = $2 ORDER BY created_at DESC LIMIT 20`,
    [matchId, userId],
  );
  return result.rows;
}

export async function oversWithUnscoredPredictions(
  matchId: string,
  cycle: number,
): Promise<{ innings: InningsNumber; over: number }[]> {
  const result = await pool.query(
    'SELECT DISTINCT innings, over FROM predictions WHERE match_id = $1 AND cycle = $2 AND points IS NULL',
    [matchId, cycle],
  );
  return result.rows;
}

export interface OverScore {
  matchId: string;
  cycle: number;
  innings: InningsNumber;
  over: number;
  runs: number | null; // null: the innings ended before this over
}

// `points IS NULL` makes this safe to run twice: a scored prediction is never scored again.
export async function savePoints(over: OverScore, bucket: Bucket, points: number): Promise<void> {
  await pool.query(
    `UPDATE predictions SET points = $6, actual_runs = $7
     WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over = $4 AND bucket = $5 AND points IS NULL`,
    [over.matchId, over.cycle, over.innings, over.over, bucket, points, over.runs],
  );
}

// Everyone who has predicted, best first. Equal points: whoever joined in first is ahead.
const RANKING = `
  SELECT row_number() OVER (ORDER BY coalesce(sum(p.points), 0) DESC, min(p.created_at))::int AS rank,
         u.id AS "userId", u.name, coalesce(sum(p.points), 0)::int AS points
  FROM predictions p JOIN users u ON u.id = p.user_id
  WHERE p.match_id = $1
  GROUP BY u.id, u.name`;

export async function topOfLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
  const result = await pool.query<LeaderboardEntry>(`${RANKING} ORDER BY rank LIMIT 20`, [matchId]);
  return result.rows;
}

export async function leaderboardEntryOf(matchId: string, userId: string): Promise<LeaderboardEntry | null> {
  const result = await pool.query<LeaderboardEntry>(
    `SELECT * FROM (${RANKING}) ranking WHERE "userId" = $2`,
    [matchId, userId],
  );
  return result.rows[0] ?? null;
}

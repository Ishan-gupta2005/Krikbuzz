import type { InningsSummary } from '../../../shared/types.ts';
import { pool } from './pool.ts';

// Returns false if this innings already has a summary.
export async function insertSummary(matchId: string, s: InningsSummary): Promise<boolean> {
  const result = await pool.query(
    `INSERT INTO innings_summaries (match_id, cycle, innings, summary, highlights, source)
     VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
    [matchId, s.cycle, s.innings, s.summary, JSON.stringify(s.highlights), s.source],
  );
  return result.rowCount === 1;
}

// The newest summaries, oldest first.
export async function listSummaries(matchId: string): Promise<InningsSummary[]> {
  const result = await pool.query<InningsSummary>(
    `SELECT cycle, innings, summary, highlights, source FROM innings_summaries
     WHERE match_id = $1 ORDER BY cycle DESC, innings DESC LIMIT 4`,
    [matchId],
  );
  return result.rows.reverse();
}

export async function deleteOldSummaries(matchId: string, currentCycle: number): Promise<void> {
  await pool.query('DELETE FROM innings_summaries WHERE match_id = $1 AND cycle < $2', [matchId, currentCycle - 5]);
}

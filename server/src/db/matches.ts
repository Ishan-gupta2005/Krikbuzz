import type { MatchSummary } from '../../../shared/types.ts';
import { MALABAR, THAR } from '../cricket/teams.ts';
import { getLastBall } from './balls.ts';
import { pool } from './pool.ts';

export interface Match {
  id: string;
  title: string;
  teamA: string;
  teamB: string;
  status: MatchSummary['status'];
  cycle: number;
}

const COLUMNS = 'id, title, team_a AS "teamA", team_b AS "teamB", status, cycle';

export async function getMatch(id: string): Promise<Match | null> {
  const result = await pool.query<Match>(`SELECT ${COLUMNS} FROM matches WHERE id = $1`, [id]);
  return result.rows[0] ?? null;
}

// The demo match first, then the newest.
export async function listMatches(): Promise<Match[]> {
  const result = await pool.query<Match>(
    `SELECT ${COLUMNS} FROM matches ORDER BY id = 'demo' DESC, created_at DESC LIMIT 50`,
  );
  return result.rows;
}

// Adds what the match list and the scoreboard need: the latest ball carries the full score.
export async function withLastBall(match: Match): Promise<MatchSummary> {
  return { ...match, lastBall: await getLastBall(match.id) };
}

export async function createMatchIfMissing(id: string, title: string): Promise<void> {
  await pool.query(
    'INSERT INTO matches (id, title, team_a, team_b) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING',
    [id, title, MALABAR.name, THAR.name],
  );
}

// Simulated matches are created by admins. Only the newest are kept (with their balls), so
// they cannot fill the database.
export async function deleteOldMatches(keep: number): Promise<void> {
  await pool.query(
    `DELETE FROM matches WHERE id <> 'demo' AND status <> 'live' AND id NOT IN
       (SELECT id FROM matches WHERE id <> 'demo' ORDER BY created_at DESC LIMIT $1)`,
    [keep],
  );
}

export async function setCycle(id: string, cycle: number): Promise<void> {
  await pool.query('UPDATE matches SET cycle = $2 WHERE id = $1', [id, cycle]);
}

export async function setStatus(id: string, status: Match['status']): Promise<void> {
  await pool.query('UPDATE matches SET status = $2 WHERE id = $1', [id, status]);
}

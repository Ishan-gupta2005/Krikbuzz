import type { BallMessage } from '../../../shared/types.ts';
import { toScore } from '../../../shared/reducer.ts';
import { pool } from './pool.ts';

interface BallRow {
  match_id: string;
  seq: number;
  cycle: number;
  innings: 1 | 2;
  over: number;
  ball: number;
  batting_team: string;
  batter: string;
  non_striker: string;
  bowler: string;
  runs_bat: number;
  extras: number;
  extra_type: BallMessage['extraType'];
  legal: boolean;
  wicket_kind: NonNullable<BallMessage['wicket']>['kind'] | null;
  player_out: string | null;
  score_runs: number;
  score_wickets: number;
  score_legal_balls: number;
  target: number | null;
  commentary: string | null;
  commentary_source: BallMessage['commentarySource'];
  created_at: Date;
}

function toBallMessage(row: BallRow): BallMessage {
  return {
    type: 'ball',
    seq: row.seq,
    matchId: row.match_id,
    cycle: row.cycle,
    innings: row.innings,
    over: row.over,
    ball: row.ball,
    battingTeam: row.batting_team,
    batter: row.batter,
    nonStriker: row.non_striker,
    bowler: row.bowler,
    runs: row.runs_bat + row.extras,
    runsBat: row.runs_bat,
    extras: row.extras,
    extraType: row.extra_type,
    legal: row.legal,
    isWicket: row.wicket_kind !== null,
    wicket: row.wicket_kind && row.player_out ? { kind: row.wicket_kind, playerOut: row.player_out } : null,
    score: toScore({
      runs: row.score_runs,
      wickets: row.score_wickets,
      legalBalls: row.score_legal_balls,
      target: row.target,
    }),
    commentary: row.commentary,
    commentarySource: row.commentary_source,
    ts: row.created_at.toISOString(),
  };
}

export async function insertBall(ball: BallMessage): Promise<void> {
  await pool.query(
    `INSERT INTO balls (match_id, seq, cycle, innings, over, ball, batting_team, batter, non_striker, bowler,
                        runs_bat, extras, extra_type, legal, wicket_kind, player_out,
                        score_runs, score_wickets, score_legal_balls, target, created_at,
                        commentary, commentary_source)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21,
             $22, $23)`,
    [
      ball.matchId, ball.seq, ball.cycle, ball.innings, ball.over, ball.ball,
      ball.battingTeam, ball.batter, ball.nonStriker, ball.bowler,
      ball.runsBat, ball.extras, ball.extraType, ball.legal,
      ball.wicket?.kind ?? null, ball.wicket?.playerOut ?? null,
      ball.score.runs, ball.score.wickets, ball.score.legalBalls, ball.score.target, ball.ts,
      ball.commentary, ball.commentarySource,
    ],
  );
}

export async function getBallsSince(matchId: string, since: number): Promise<BallMessage[]> {
  const result = await pool.query<BallRow>(
    'SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq',
    [matchId, since],
  );
  return result.rows.map(toBallMessage);
}

export async function getCycleBalls(matchId: string, cycle: number): Promise<BallMessage[]> {
  const result = await pool.query<BallRow>(
    'SELECT * FROM balls WHERE match_id = $1 AND cycle = $2 ORDER BY seq',
    [matchId, cycle],
  );
  return result.rows.map(toBallMessage);
}

export async function getLastBall(matchId: string): Promise<BallMessage | null> {
  const result = await pool.query<BallRow>(
    'SELECT * FROM balls WHERE match_id = $1 ORDER BY seq DESC LIMIT 1',
    [matchId],
  );
  return result.rows[0] ? toBallMessage(result.rows[0]) : null;
}

// The first line saved for a ball stays. Returns false if there already was one.
export async function saveCommentary(
  matchId: string,
  seq: number,
  text: string,
  source: 'ai' | 'template',
): Promise<boolean> {
  const result = await pool.query(
    `UPDATE balls SET commentary = $3, commentary_source = $4
     WHERE match_id = $1 AND seq = $2 AND commentary IS NULL`,
    [matchId, seq, text, source],
  );
  return result.rowCount === 1;
}

// The loop produces about 43,000 balls a day. Only the current and previous cycle are kept,
// otherwise a free database would fill up within weeks.
export async function deleteOldBalls(matchId: string, currentCycle: number): Promise<void> {
  await pool.query('DELETE FROM balls WHERE match_id = $1 AND cycle < $2', [matchId, currentCycle - 1]);
}

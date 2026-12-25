import { BALLS_PER_INNINGS, MAX_WICKETS } from '../../../shared/reducer.ts';
import type { BallMessage, InningsNumber } from '../../../shared/types.ts';

// The over fans can predict now: the one after the over being bowled. null at the very end
// of the match, when there is no over left.
export function nextOverOf(ball: BallMessage): { innings: InningsNumber; over: number } | null {
  const { runs, wickets, legalBalls, target } = ball.score;
  const chaseWon = target !== null && runs >= target;
  const inningsOver = wickets === MAX_WICKETS || legalBalls === BALLS_PER_INNINGS || chaseWon;
  if (!inningsOver && ball.over < 19) return { innings: ball.innings, over: ball.over + 1 };
  return ball.innings === 1 ? { innings: 2, over: 0 } : null;
}

export type Tone = 'dot' | 'runs' | 'four' | 'six' | 'wicket' | 'extra';

// The short text and colour of a ball, for the chips.
export function ballChip(ball: BallMessage): { label: string; tone: Tone; spoken: string } {
  if (ball.wicket) return { label: 'W', tone: 'wicket', spoken: `wicket, ${ball.wicket.kind}` };
  if (ball.extraType) {
    const short = { wide: 'wd', noball: 'nb', bye: 'b', legbye: 'lb' }[ball.extraType];
    const long = { wide: 'wide', noball: 'no-ball', bye: 'bye', legbye: 'leg bye' }[ball.extraType];
    return { label: ball.runs === 1 ? short : `${ball.runs}${short}`, tone: 'extra', spoken: `${long}, ${ball.runs}` };
  }
  if (ball.runsBat === 4) return { label: '4', tone: 'four', spoken: 'four' };
  if (ball.runsBat === 6) return { label: '6', tone: 'six', spoken: 'six' };
  if (ball.runsBat === 0) return { label: '', tone: 'dot', spoken: 'no run' };
  return { label: String(ball.runsBat), tone: 'runs', spoken: `${ball.runsBat} run${ball.runsBat === 1 ? '' : 's'}` };
}

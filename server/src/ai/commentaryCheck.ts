import type { BallMessage, WicketKind } from '../../../shared/types.ts';
import { numbersIn, playersIn } from './textFacts.ts';

const MAX_LENGTH = 140;

// How a text would say that a batter is out. Only the kind that really happened may appear.
const WICKET_WORDS: Record<WicketKind, RegExp> = {
  bowled: /\b(clean )?bowled\b|\bcastled\b|\btimber\b|\bstumps\b/i,
  caught: /\bcaught\b|\bcatch\b/i,
  lbw: /\blbw\b|\bleg before\b|\bplumb\b/i,
  stumped: /\bstumped\b|\bstumping\b/i,
  'run out': /\brun[ -]out\b/i,
};
const ANY_WICKET = /\b(out|wicket|gone|dismissed|departs|falls)\b/i;

// Things one ball's data can never prove: milestones, sequences, field positions, speeds, crowd.
const UNPROVABLE =
  /\b(century|half-century|hat-?trick|maiden|milestone|consecutive|successive|again|another|back-to-back|in a row|first|second|third|cover|point|mid-?wicket|mid-?off|mid-?on|long-?on|long-?off|third man|fine leg|square leg|slips?|gully|yorker|bouncer|full toss|googly|crowd|km\/?h|kmph|mph)\b/i;

// The same for the story around a ball (is it the end of an over, a first run, a comeback?) and for
// how it was played. The data holds only the result: "blocked" and "beaten" look the same in it.
const INVENTED_STORY =
  /\b((start|begin|open|finish|end|close|wrap|continu|welcom)\w*|(the|this|that) over|off the mark|(bounc\w+|fights?) back|more|on fire|in form|still|finally|next|last|previous|beat(s|en|ing)?|gaps?|field(er|ers|ing)?|(block|defend|nudg|edg|driv|pull|sweep|swept|flick|glanc|hook)\w*|cuts?)\b/i;

// Decides whether a line of AI commentary is supported by its ball. Anything doubtful is
// refused, because a plain true line is better than an exciting wrong one.
export function isTrueToBall(text: string, ball: BallMessage): boolean {
  if (text.trim() === '' || text.length > MAX_LENGTH || text.includes('\n')) return false;
  if (UNPROVABLE.test(text) || INVENTED_STORY.test(text)) return false;

  const { score } = ball;
  const allowedNumbers = [
    ball.runs, ball.runsBat, ball.extras, score.runs, score.wickets, score.overs, score.target,
  ].map((n) => String(Number(n ?? 0)));
  if (!numbersIn(text).every((n) => allowedNumbers.includes(n))) return false;

  const present = [ball.batter, ball.nonStriker, ball.bowler];
  if (!playersIn(text).every((player) => present.includes(player))) return false;

  // Claims about what happened must match what happened.
  if (/\bfours?\b/i.test(text) && ball.runsBat !== 4 && score.wickets !== 4) return false;
  if (/\b(six|sixer|maximum)\b/i.test(text) && ball.runsBat !== 6 && score.wickets !== 6) return false;
  if (/\bboundary\b/i.test(text) && ball.runsBat !== 4 && ball.runsBat !== 6) return false;
  if (/\b(dot|no run)\b/i.test(text) && ball.runs !== 0) return false;
  if (/\bsingle\b/i.test(text) && ball.runs !== 1) return false;
  if (/\bwides?\b/i.test(text) && ball.extraType !== 'wide') return false;
  if (/\bno-?ball\b/i.test(text) && ball.extraType !== 'noball') return false;
  if (/\bbyes?\b/i.test(text) && ball.extraType !== 'bye' && ball.extraType !== 'legbye') return false;

  for (const [kind, words] of Object.entries(WICKET_WORDS)) {
    if (words.test(text) && ball.wicket?.kind !== kind) return false;
  }
  return ball.wicket ? saysWicket(text) : !ANY_WICKET.test(text);
}

function saysWicket(text: string): boolean {
  return ANY_WICKET.test(text) || Object.values(WICKET_WORDS).some((words) => words.test(text));
}

import type { BallMessage, WicketKind } from '../../../shared/types.ts';

// Commentary written by code. Used when the AI is off, slow, out of quota or got a fact wrong,
// so every ball always has a line and that line is always true.
const RUN_LINES: Record<number, string[]> = {
  0: ['{bowler} to {batter}, no run.', 'Dot ball. {bowler} keeps {batter} quiet.', '{batter} cannot get {bowler} away.'],
  1: ['{batter} takes a single off {bowler}.', 'One run to {batter}.', '{batter} rotates the strike.'],
  2: ['{batter} comes back for two.', 'Two runs to {batter} off {bowler}.'],
  3: ['Good running, three to {batter}.', '{batter} picks up three off {bowler}.'],
  4: ['FOUR! {batter} finds the rope off {bowler}.', 'FOUR to {batter}!', 'That races away. FOUR for {batter}.'],
  6: ['SIX! {batter} launches {bowler} over the rope.', 'SIX! Huge hit from {batter}.', '{batter} goes all the way. SIX!'],
};
const WICKET_LINES: Record<WicketKind, string> = {
  bowled: 'OUT! {bowler} bowls {out}.',
  caught: 'OUT! {out} is caught off {bowler}.',
  lbw: 'OUT! {out} is lbw to {bowler}.',
  stumped: 'OUT! {out} is stumped off {bowler}.',
  'run out': 'OUT! {out} is run out.',
};

export function templateCommentary(ball: BallMessage): string {
  return pickLine(ball)
    .replaceAll('{batter}', ball.batter)
    .replaceAll('{bowler}', ball.bowler)
    .replaceAll('{out}', ball.wicket?.playerOut ?? '');
}

function pickLine(ball: BallMessage): string {
  const extras = ball.extras === 1 ? 'one run' : `${ball.extras} runs`;
  if (ball.wicket) return WICKET_LINES[ball.wicket.kind];
  if (ball.extraType === 'wide') return `Wide from {bowler}, ${extras} added.`;
  if (ball.extraType === 'bye') return `Byes, ${extras} to the total.`;
  if (ball.extraType === 'legbye') return `Leg byes, ${extras} to the total.`;
  if (ball.extraType === 'noball') return `No-ball from {bowler}, ${ball.runs === 1 ? 'one run' : `${ball.runs} runs`} in all.`;
  const lines = RUN_LINES[ball.runsBat]!;
  return lines[ball.seq % lines.length]!; // the same ball always gets the same line
}

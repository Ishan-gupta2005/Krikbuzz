import { z } from 'zod';
import type { BallMessage } from '../../../shared/types.ts';
import { saveCommentary } from '../db/balls.ts';
import { publish } from '../realtime/bus.ts';
import { isFollowed } from '../realtime/interest.ts';
import { isTrueToBall } from './commentaryCheck.ts';
import { complete, hasLlm } from './llm.ts';
import { templateCommentary } from './templates.ts';

// One AI call per ball would be 30 a minute, more than any free plan allows. So balls are
// collected for a few seconds and one call writes a line for each of them.
const BATCH_MS = 10_000;
const waiting = new Map<string, BallMessage[]>(); // match id -> balls without a line yet

const SYSTEM = `You are a lively cricket commentator. You get a JSON list of balls. Write one line for each ball.
Rules:
- At most 110 characters per line, plain text, present tense, varied wording.
- Use only the facts in that ball's own data. Name the batter or the bowler.
- Never mention fielders, shot direction, field positions, speed, type of delivery, the crowd, milestones or other balls.
- Do not write any number except runs from this ball or the score as given.
- If "wicket" is null, do not write "out", "gone" or "wicket". If it is set, say who is out and how.
Answer with JSON only: {"lines":[{"seq":<seq>,"text":"<line>"}]}`;

const answerSchema = z.object({ lines: z.array(z.object({ seq: z.number(), text: z.string() })) });

// Whether the AI should write the lines of this match now. If not, each ball is stored
// together with its template line and needs no second write.
export function wantsAiCommentary(matchId: string): boolean {
  return hasLlm() && isFollowed(matchId);
}

// Called after the ball has been sent to fans. It returns at once: the feed never waits for a line.
export function queueAiCommentary(ball: BallMessage): void {
  const batch = waiting.get(ball.matchId);
  if (batch) {
    batch.push(ball);
    return;
  }
  waiting.set(ball.matchId, [ball]);
  setTimeout(() => void writeBatch(ball.matchId), BATCH_MS);
}

async function writeBatch(matchId: string): Promise<void> {
  const balls = waiting.get(matchId) ?? [];
  waiting.delete(matchId);
  const answer = await complete({
    task: 'commentary',
    system: SYSTEM,
    user: JSON.stringify(balls.map(promptBall)),
    schema: answerSchema,
    timeoutMs: 8000,
  });
  for (const ball of balls) {
    const text = answer?.lines.find((line) => line.seq === ball.seq)?.text.trim();
    if (text && isTrueToBall(text, ball)) await finish(ball, text, 'ai');
    else await finish(ball, templateCommentary(ball), 'template');
  }
}

// Only what the line may talk about. What the model does not see, it cannot repeat wrongly.
function promptBall(ball: BallMessage) {
  return {
    seq: ball.seq,
    batter: ball.batter,
    bowler: ball.bowler,
    runsOffBat: ball.runsBat,
    extras: ball.extras,
    extraType: ball.extraType,
    wicket: ball.wicket,
    score: `${ball.score.runs}/${ball.score.wickets}`,
  };
}

async function finish(ball: BallMessage, text: string, source: 'ai' | 'template'): Promise<void> {
  try {
    const saved = await saveCommentary(ball.matchId, ball.seq, text, source);
    if (saved) publish(ball.matchId, { type: 'commentary', ballSeq: ball.seq, text, source });
  } catch (err) {
    console.error(`Commentary for ball ${ball.seq} was not saved:`, err);
  }
}

// After a restart: balls whose line was still being written get a template line.
export async function fillMissingCommentary(balls: BallMessage[]): Promise<void> {
  for (const ball of balls) {
    if (ball.commentary === null) await finish(ball, templateCommentary(ball), 'template');
  }
}

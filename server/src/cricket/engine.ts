import type { BallMessage, InningsCard } from '../../../shared/types.ts';
import { fillMissingCommentary, queueAiCommentary, wantsAiCommentary } from '../ai/commentary.ts';
import { summariseInnings } from '../ai/summary.ts';
import { templateCommentary } from '../ai/templates.ts';
import { deleteOldBalls, getCycleBalls, getLastBall, insertBall } from '../db/balls.ts';
import { deleteOldChat } from '../db/chat.ts';
import { getMatch, setCycle, setStatus } from '../db/matches.ts';
import { deleteOldSummaries } from '../db/summaries.ts';
import { scoreFinishedOvers } from '../predictions/service.ts';
import { sendWicketAlerts } from '../push/wicketAlerts.ts';
import { publish } from '../realtime/bus.ts';
import { applyBall, buildScorecard, isInningsOver, isOverComplete, newInnings, toScore } from '../../../shared/reducer.ts';
import { nextBall } from './simulator.ts';
import { MALABAR, THAR } from './teams.ts';

export const DEMO_ID = 'demo';
const CHAT_MESSAGES_KEPT = 500;

export interface LiveMatch {
  id: string;
  cycle: number;
  lastSeq: number;
  innings: InningsCard[]; // one card, or two once the chase has started
}

// Rebuilds a match from its stored balls. Used at boot and after any failed write, so the
// database is always the truth and memory is only a copy of it.
export async function loadLiveMatch(matchId: string): Promise<LiveMatch> {
  const match = await getMatch(matchId);
  if (!match) throw new Error(`Match ${matchId} does not exist`);
  const balls = await getCycleBalls(matchId, match.cycle);
  const lastBall = await getLastBall(matchId);
  return {
    id: matchId,
    cycle: match.cycle,
    lastSeq: lastBall?.seq ?? 0,
    innings: buildScorecard(balls),
  };
}

export function isMatchOver(live: LiveMatch): boolean {
  const second = live.innings[1];
  return second !== undefined && isInningsOver(second);
}

// Plays one ball: simulate, store, then send to fans. If storing fails, this throws and
// `live` is unchanged, so no fan ever sees a ball that could not be replayed later.
export async function playBall(live: LiveMatch): Promise<BallMessage> {
  if (isMatchOver(live)) await startNextCycle(live);

  const card = currentInnings(live);
  // The teams take turns to bat first.
  const malabarBats = (card.innings === 1) === (live.cycle % 2 === 1);
  const delivery = malabarBats
    ? nextBall(card, MALABAR, THAR, Math.random)
    : nextBall(card, THAR, MALABAR, Math.random);
  const updatedCard = applyBall(card, delivery);

  const message: BallMessage = {
    ...delivery,
    type: 'ball',
    seq: live.lastSeq + 1,
    matchId: live.id,
    cycle: live.cycle,
    runs: delivery.runsBat + delivery.extras,
    isWicket: delivery.wicket !== null,
    score: toScore(updatedCard),
    commentary: null,
    commentarySource: null,
    ts: new Date().toISOString(),
  };
  if (!wantsAiCommentary(live.id)) {
    message.commentary = templateCommentary(message);
    message.commentarySource = 'template';
  }
  await insertBall(message);

  live.lastSeq = message.seq;
  live.innings[card.innings - 1] = updatedCard;
  publish(live.id, message);
  if (message.commentary === null) queueAiCommentary(message);
  if (message.isWicket) sendWicketAlerts(message).catch((err) => console.error('Wicket alerts failed:', err));
  if (isOverComplete(updatedCard, delivery) || isInningsOver(updatedCard)) scoreInBackground(live);
  if (isInningsOver(updatedCard)) {
    summariseInnings(live.id, live.cycle, card.innings).catch((err) =>
      console.error(`Summary failed for match ${live.id}:`, err),
    );
  }
  return message;
}

// Not awaited by the ball loop: slow or failing work here must never delay the next ball.
function scoreInBackground(live: LiveMatch): void {
  scoreFinishedOvers(live.id, live.cycle, [...live.innings]).catch((err) =>
    console.error(`Scoring failed for match ${live.id}:`, err),
  );
}

// Finishes background work that was lost if the server stopped in the middle of it.
function catchUp(live: LiveMatch): void {
  scoreInBackground(live);
  const { lastSeq } = live; // newer balls are already being handled
  getCycleBalls(live.id, live.cycle)
    .then((balls) => fillMissingCommentary(balls.filter((ball) => ball.seq <= lastSeq)))
    .catch((err) => console.error(`Commentary catch-up failed for match ${live.id}:`, err));
}

function currentInnings(live: LiveMatch): InningsCard {
  const firstToBat = live.cycle % 2 === 1 ? MALABAR.name : THAR.name;
  const secondToBat = live.cycle % 2 === 1 ? THAR.name : MALABAR.name;
  const [first, second] = live.innings;
  if (!first) return newInnings(1, firstToBat, null);
  if (!isInningsOver(first)) return first;
  return second ?? newInnings(2, secondToBat, first.runs + 1);
}

async function startNextCycle(live: LiveMatch): Promise<void> {
  const cycle = live.cycle + 1;
  await setCycle(live.id, cycle);
  await deleteOldBalls(live.id, cycle);
  await deleteOldSummaries(live.id, cycle);
  await deleteOldChat(live.id, CHAT_MESSAGES_KEPT);
  live.cycle = cycle;
  live.innings = [];
}

// --- The timer loop ---

interface Loop {
  timer: NodeJS.Timeout | null;
  stopped: boolean;
}
const loops = new Map<string, Loop>();

export function runningMatches(): string[] {
  return [...loops.keys()];
}

export function startLoop(matchId: string, intervalMs: number): void {
  stopLoop(matchId);
  const repeat = matchId === DEMO_ID; // the demo match repeats forever, any other is played once
  const loop: Loop = { timer: null, stopped: false };
  loops.set(matchId, loop);
  let live: LiveMatch | null = null;

  async function tick() {
    const startedAt = performance.now(); // unlike Date.now(), not affected when the server's clock is corrected
    try {
      if (!live) {
        live = await loadLiveMatch(matchId);
        catchUp(live);
      }
      if (isMatchOver(live) && !repeat) {
        stopLoop(matchId);
        await setStatus(matchId, 'finished');
        return;
      }
      await playBall(live);
    } catch (err) {
      // The write may or may not have reached the database, so reload before the next ball.
      live = null;
      console.error(`Ball failed for match ${matchId}:`, err instanceof Error ? err.message : err);
    }
    // Schedule only after this ball is done, so two ticks never overlap. The time already
    // spent is taken off, which keeps the pace steady.
    if (!loop.stopped) loop.timer = setTimeout(tick, Math.max(0, intervalMs - (performance.now() - startedAt)));
  }
  void tick();
}

export function stopLoop(matchId: string): void {
  const loop = loops.get(matchId);
  if (!loop) return;
  loop.stopped = true;
  if (loop.timer) clearTimeout(loop.timer);
  loops.delete(matchId);
}

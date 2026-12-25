import type { BallMessage, InningsCard } from '../../../shared/types.ts';
import { applyBall, isInningsOver, newInnings, toScore } from '../../src/cricket/reducer.ts';
import { nextBall, type Rng } from '../../src/cricket/simulator.ts';
import { MALABAR, THAR } from '../../src/cricket/teams.ts';

// Small seeded random generator (mulberry32): the same seed always gives the same match.
export function seededRng(seed: number): Rng {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Plays a full match without a database. Malabar bats first.
export function playMatch(seed: number): { balls: BallMessage[]; cards: InningsCard[] } {
  const rng = seededRng(seed);
  const balls: BallMessage[] = [];
  const cards: InningsCard[] = [];
  for (const innings of [1, 2] as const) {
    const [batting, bowling] = innings === 1 ? [MALABAR, THAR] : [THAR, MALABAR];
    let card = newInnings(innings, batting.name, cards[0] ? cards[0].runs + 1 : null);
    while (!isInningsOver(card)) {
      const delivery = nextBall(card, batting, bowling, rng);
      card = applyBall(card, delivery);
      balls.push({
        ...delivery, type: 'ball', seq: balls.length + 1, matchId: 'test', cycle: 1,
        runs: delivery.runsBat + delivery.extras, isWicket: delivery.wicket !== null, score: toScore(card),
        commentary: null, commentarySource: null, ts: '2026-12-26T00:00:00.000Z',
      });
    }
    cards.push(card);
  }
  return { balls, cards };
}

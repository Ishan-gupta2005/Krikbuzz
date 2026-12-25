import type { Delivery, ExtraType, InningsCard, WicketKind } from '../../../shared/types.ts';
import type { Team } from './teams.ts';

// Returns a number from 0 up to 1. Passed in, so tests can use a seeded one and get the same match again.
export type Rng = () => number;

type Outcome = 'dot' | 'one' | 'two' | 'three' | 'four' | 'six' | 'wide' | 'noball' | 'bye' | 'legbye' | 'wicket';

// How often each outcome happens in each phase, out of roughly 100.
const POWERPLAY: Record<Outcome, number> = {
  dot: 40, one: 28, two: 5, three: 0.5, four: 14, six: 4, wide: 3, noball: 0.5, bye: 0.5, legbye: 1.5, wicket: 4,
};
const MIDDLE: Record<Outcome, number> = {
  dot: 30, one: 41, two: 8, three: 0.5, four: 9, six: 4.5, wide: 2.5, noball: 0.5, bye: 0.5, legbye: 1.5, wicket: 4.5,
};
const DEATH: Record<Outcome, number> = {
  dot: 23, one: 33, two: 9, three: 0.5, four: 13, six: 9, wide: 4, noball: 0.5, bye: 0.5, legbye: 1.5, wicket: 8,
};

const WICKET_KINDS: Record<WicketKind, number> = { caught: 58, bowled: 20, lbw: 11, 'run out': 8, stumped: 3 };

export function nextBall(card: InningsCard, batting: Team, bowling: Team, rng: Rng): Delivery {
  const { batter, nonStriker } = pickBatters(card, batting);
  const over = Math.floor(card.legalBalls / 6);

  const delivery: Delivery = {
    innings: card.innings,
    over,
    ball: (card.legalBalls % 6) + 1,
    battingTeam: card.battingTeam,
    batter,
    nonStriker,
    bowler: card.bowler ?? pickBowler(card, bowling, rng),
    runsBat: 0,
    extras: 0,
    extraType: null,
    legal: true,
    wicket: null,
  };

  const outcome = pickWeighted(over < 6 ? POWERPLAY : over < 15 ? MIDDLE : DEATH, rng);
  switch (outcome) {
    case 'dot': return delivery;
    case 'one': return { ...delivery, runsBat: 1 };
    case 'two': return { ...delivery, runsBat: 2 };
    case 'three': return { ...delivery, runsBat: 3 };
    case 'four': return { ...delivery, runsBat: 4 };
    case 'six': return { ...delivery, runsBat: 6 };
    case 'wide': return extra(delivery, 'wide', 1, false);
    case 'noball': return { ...extra(delivery, 'noball', 1, false), runsBat: rng() < 0.5 ? 0 : 1 };
    case 'bye':
    case 'legbye': return extra(delivery, outcome, 1, true);
    case 'wicket': return wicket(delivery, rng);
  }
}

function extra(delivery: Delivery, extraType: ExtraType, extras: number, legal: boolean): Delivery {
  return { ...delivery, extraType, extras, legal };
}

function wicket(delivery: Delivery, rng: Rng): Delivery {
  const kind = pickWeighted(WICKET_KINDS, rng);
  // Only in a run out can the non-striker be the one who is out.
  const nonStrikerOut = kind === 'run out' && rng() < 0.4;
  return { ...delivery, wicket: { kind, playerOut: nonStrikerOut ? delivery.nonStriker : delivery.batter } };
}

// Fills any empty end with the next player in the batting order.
function pickBatters(card: InningsCard, batting: Team) {
  let next = card.batters.length;
  const batter = card.striker ?? batting.players[next++]!;
  const nonStriker = card.nonStriker ?? batting.players[next]!;
  return { batter, nonStriker };
}

// The bowler with the fewest overs so far, but never the one who bowled the last over.
// Keeping the five level means each ends on exactly 4 overs and nobody is left stuck.
function pickBowler(card: InningsCard, bowling: Team, rng: Rng): string {
  const ballsBowled = (name: string) => card.bowlers.find((b) => b.name === name)?.legalBalls ?? 0;
  const candidates = bowling.bowlers.filter((name) => name !== card.previousBowler);
  const fewest = Math.min(...candidates.map(ballsBowled));
  const rested = candidates.filter((name) => ballsBowled(name) === fewest);
  return rested[Math.floor(rng() * rested.length)]!;
}

// Picks one key at random, where a key with twice the weight is picked twice as often.
function pickWeighted<K extends string>(weights: Record<K, number>, rng: Rng): K {
  const entries = Object.entries(weights) as [K, number][];
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let point = rng() * total;
  for (const [key, weight] of entries) {
    point -= weight;
    if (point < 0) return key;
  }
  return entries[0]![0];
}

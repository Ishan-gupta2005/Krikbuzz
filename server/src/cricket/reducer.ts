import type { BatterLine, BowlerLine, Delivery, InningsCard, InningsNumber, Score } from '../../../shared/types.ts';

export const BALLS_PER_INNINGS = 120;
export const MAX_WICKETS = 10;

export function newInnings(innings: InningsNumber, battingTeam: string, target: number | null): InningsCard {
  return {
    innings,
    battingTeam,
    target,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: { wide: 0, noball: 0, bye: 0, legbye: 0 },
    batters: [],
    bowlers: [],
    fallOfWickets: [],
    runsPerOver: [],
    striker: null,
    nonStriker: null,
    bowler: null,
    previousBowler: null,
  };
}

// The scoring rules of cricket, one ball at a time. Every number in the app comes from here.
// Works on a copy, so the card passed in is left unchanged.
export function applyBall(before: InningsCard, ball: Delivery): InningsCard {
  const card = structuredClone(before);
  const totalRuns = ball.runsBat + ball.extras;

  const batter = findOrAddBatter(card, ball.batter);
  findOrAddBatter(card, ball.nonStriker);
  const bowler = findOrAddBowler(card, ball.bowler);

  // Team
  card.runs += totalRuns;
  if (ball.extraType) card.extras[ball.extraType] += ball.extras;
  card.runsPerOver[ball.over] = (card.runsPerOver[ball.over] ?? 0) + totalRuns;
  if (ball.legal) card.legalBalls += 1;

  // Batter: a wide is not a ball faced, a no-ball is.
  if (ball.extraType !== 'wide') batter.balls += 1;
  batter.runs += ball.runsBat;
  if (ball.runsBat === 4) batter.fours += 1;
  if (ball.runsBat === 6) batter.sixes += 1;
  batter.strikeRate = round2((batter.runs * 100) / (batter.balls || 1));

  // Bowler: byes and leg-byes are not charged to the bowler, wides and no-balls are.
  const isBye = ball.extraType === 'bye' || ball.extraType === 'legbye';
  bowler.runs += isBye ? ball.runsBat : totalRuns;
  if (ball.legal) bowler.legalBalls += 1;
  bowler.overs = formatOvers(bowler.legalBalls);
  bowler.economy = ratePerOver(bowler.runs, bowler.legalBalls);

  if (ball.wicket) {
    const { kind, playerOut } = ball.wicket;
    card.wickets += 1;
    if (kind !== 'run out') bowler.wickets += 1;
    findOrAddBatter(card, playerOut).out = { kind, bowler: ball.bowler };
    card.fallOfWickets.push({
      wicket: card.wickets,
      runs: card.runs,
      overs: formatOvers(card.legalBalls),
      playerOut,
    });
  }

  moveBatters(card, ball);
  moveBowler(card, ball);
  return card;
}

// Works out who faces the next ball.
function moveBatters(card: InningsCard, ball: Delivery): void {
  card.striker = ball.batter;
  card.nonStriker = ball.nonStriker;

  // The one-run penalty of a wide or no-ball is not run, so it does not swap the batters.
  const penalty = ball.extraType === 'wide' || ball.extraType === 'noball' ? 1 : 0;
  const runsRun = ball.runsBat + ball.extras - penalty;
  if (runsRun % 2 === 1) swapEnds(card);

  // The new batter takes the place of the one who is out.
  if (ball.wicket?.playerOut === card.striker) card.striker = null;
  if (ball.wicket?.playerOut === card.nonStriker) card.nonStriker = null;

  if (isOverComplete(card, ball)) swapEnds(card);
}

function moveBowler(card: InningsCard, ball: Delivery): void {
  if (isOverComplete(card, ball)) {
    card.previousBowler = ball.bowler;
    card.bowler = null;
  } else {
    card.bowler = ball.bowler;
  }
}

function swapEnds(card: InningsCard): void {
  [card.striker, card.nonStriker] = [card.nonStriker, card.striker];
}

// `card` is the state after `ball`. The legal check matters: a wide at the start of an over
// also leaves legalBalls on a multiple of 6.
export function isOverComplete(card: InningsCard, ball: Delivery): boolean {
  return ball.legal && card.legalBalls % 6 === 0;
}

export function isInningsOver(card: InningsCard): boolean {
  const chaseWon = card.target !== null && card.runs >= card.target;
  return card.wickets === MAX_WICKETS || card.legalBalls === BALLS_PER_INNINGS || chaseWon;
}

// Rebuilds the scorecard of one match (one cycle) from its stored balls.
export function buildScorecard(balls: Delivery[]): InningsCard[] {
  const cards: InningsCard[] = [];
  for (const ball of balls) {
    let card = cards.at(-1);
    if (!card || card.innings !== ball.innings) {
      const target = card ? card.runs + 1 : null; // the chase must pass the first score
      card = newInnings(ball.innings, ball.battingTeam, target);
      cards.push(card);
    }
    cards[cards.length - 1] = applyBall(card, ball);
  }
  return cards;
}

export function toScore(card: Pick<InningsCard, 'runs' | 'wickets' | 'legalBalls' | 'target'>): Score {
  const { runs, wickets, legalBalls, target } = card;
  const ballsLeft = BALLS_PER_INNINGS - legalBalls;
  return {
    runs,
    wickets,
    overs: formatOvers(legalBalls),
    legalBalls,
    runRate: ratePerOver(runs, legalBalls),
    target,
    requiredRunRate: target === null ? null : ratePerOver(Math.max(target - runs, 0), ballsLeft),
  };
}

export function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function ratePerOver(runs: number, legalBalls: number): number {
  return legalBalls === 0 ? 0 : round2((runs * 6) / legalBalls);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function findOrAddBatter(card: InningsCard, name: string): BatterLine {
  let line = card.batters.find((b) => b.name === name);
  if (!line) {
    line = { name, runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0, out: null };
    card.batters.push(line);
  }
  return line;
}

function findOrAddBowler(card: InningsCard, name: string): BowlerLine {
  let line = card.bowlers.find((b) => b.name === name);
  if (!line) {
    line = { name, legalBalls: 0, overs: '0.0', runs: 0, wickets: 0, economy: 0 };
    card.bowlers.push(line);
  }
  return line;
}

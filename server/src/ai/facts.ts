import type { BallMessage, BatterLine, BowlerLine, InningsCard } from '../../../shared/types.ts';
import { BALLS_PER_INNINGS, buildScorecard, isInningsOver, MAX_WICKETS, toScore } from '../../../shared/reducer.ts';

export interface PlayerRuns {
  name: string;
  team: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  status: string; // "not out" or how the batter got out
}

export interface PlayerBowling {
  name: string;
  team: string;
  overs: string;
  runsConceded: number;
  wickets: number;
  economy: number;
}

export interface InningsFacts {
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  score: string; // "98/3"
  overs: string;
  runRate: number;
  finished: boolean;
  target: number | null;
  runsNeeded: number | null;
  ballsLeft: number;
  requiredRunRate: number | null;
  extras: { total: number; wides: number; noBalls: number; byes: number; legByes: number };
  fours: number;
  sixes: number;
  batters: PlayerRuns[];
  bowlers: PlayerBowling[];
  topScorer: PlayerRuns | null;
  bestBowler: PlayerBowling | null;
  fallOfWickets: string[];
  runsPerOver: { over: number; runs: number }[]; // over 1 is the first
  bestOver: { over: number; runs: number } | null;
}

export interface MatchFacts {
  teams: string[];
  result: string | null;
  battingNow: { striker: string; nonStriker: string; bowler: string } | null;
  lastBalls: string[]; // newest last, "12.3: 4"
  topScorer: PlayerRuns | null; // of the whole match
  bestBowler: PlayerBowling | null;
  innings: InningsFacts[];
}

// Everything that can be asked about, computed from the stored balls. The AI gets this sheet
// and nothing else, and its answer is checked against it.
export function buildFacts(balls: BallMessage[], teams: [string, string]): MatchFacts {
  const cards = buildScorecard(balls);
  const innings = cards.map((card) => inningsFacts(card, teams));
  const last = balls.at(-1);
  return {
    teams,
    result: resultOf(cards, teams),
    battingNow: last ? { striker: last.batter, nonStriker: last.nonStriker, bowler: last.bowler } : null,
    lastBalls: balls.slice(-12).map((ball) => `${ball.over}.${ball.ball}: ${ballLabel(ball)}`),
    topScorer: bestOf(innings.flatMap((i) => i.batters), compareBatters),
    bestBowler: bestOf(innings.flatMap((i) => i.bowlers), compareBowlers),
    innings,
  };
}

function inningsFacts(card: InningsCard, teams: string[]): InningsFacts {
  const bowlingTeam = teams.find((team) => team !== card.battingTeam)!;
  const score = toScore(card);
  const batters = card.batters.map((line) => batterFacts(line, card.battingTeam));
  const bowlers = card.bowlers.map((line) => bowlerFacts(line, bowlingTeam));
  const runsPerOver = card.runsPerOver.map((runs, index) => ({ over: index + 1, runs }));
  const { wide, noball, bye, legbye } = card.extras;
  return {
    innings: card.innings,
    battingTeam: card.battingTeam,
    bowlingTeam,
    score: `${card.runs}/${card.wickets}`,
    overs: score.overs,
    runRate: score.runRate,
    finished: isInningsOver(card),
    target: card.target,
    runsNeeded: card.target === null ? null : Math.max(card.target - card.runs, 0),
    ballsLeft: BALLS_PER_INNINGS - card.legalBalls,
    requiredRunRate: score.requiredRunRate,
    extras: { total: wide + noball + bye + legbye, wides: wide, noBalls: noball, byes: bye, legByes: legbye },
    fours: batters.reduce((sum, b) => sum + b.fours, 0),
    sixes: batters.reduce((sum, b) => sum + b.sixes, 0),
    batters,
    bowlers,
    topScorer: bestOf(batters, compareBatters),
    bestBowler: bestOf(bowlers, compareBowlers),
    fallOfWickets: card.fallOfWickets.map((w) => `${w.runs}/${w.wicket} ${w.playerOut} (${w.overs} overs)`),
    runsPerOver,
    bestOver: bestOf(runsPerOver, (a, b) => b.runs - a.runs),
  };
}

function batterFacts({ out, ...line }: BatterLine, team: string): PlayerRuns {
  const byBowler = out && out.kind !== 'run out' ? ` by ${out.bowler}` : '';
  return { ...line, team, status: out ? `${out.kind}${byBowler}` : 'not out' };
}

function bowlerFacts(line: BowlerLine, team: string): PlayerBowling {
  const { name, overs, runs, wickets, economy } = line;
  return { name, team, overs, runsConceded: runs, wickets, economy };
}

// More runs first; for equal runs, fewer balls.
const compareBatters = (a: PlayerRuns, b: PlayerRuns) => b.runs - a.runs || a.balls - b.balls;
// More wickets first; for equal wickets, fewer runs conceded.
const compareBowlers = (a: PlayerBowling, b: PlayerBowling) =>
  b.wickets - a.wickets || a.runsConceded - b.runsConceded;

function bestOf<T>(items: T[], compare: (a: T, b: T) => number): T | null {
  return [...items].sort(compare)[0] ?? null;
}

function ballLabel(ball: BallMessage): string {
  if (ball.wicket) return `wicket, ${ball.wicket.playerOut} ${ball.wicket.kind}`;
  if (ball.extraType) return `${ball.extraType}, ${ball.runs} run${ball.runs === 1 ? '' : 's'}`;
  return String(ball.runs);
}

function resultOf(cards: InningsCard[], teams: string[]): string | null {
  const [first, second] = cards;
  if (!first || !second || !isInningsOver(second)) return null;
  if (second.runs > first.runs) return `${second.battingTeam} won by ${MAX_WICKETS - second.wickets} wickets`;
  if (second.runs === first.runs) return 'The match is tied';
  const winner = teams.find((team) => team !== second.battingTeam);
  return `${winner} won by ${first.runs - second.runs} runs`;
}

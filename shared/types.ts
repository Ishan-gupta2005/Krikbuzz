// Types used by both the server and the web app. Types only: nothing here exists at runtime.

export type InningsNumber = 1 | 2;
export type ExtraType = 'wide' | 'noball' | 'bye' | 'legbye';
export type WicketKind = 'bowled' | 'caught' | 'lbw' | 'stumped' | 'run out';

export interface Wicket {
  kind: WicketKind;
  playerOut: string;
}

// What happened on one delivery, before it gets a sequence number.
export interface Delivery {
  innings: InningsNumber;
  over: number; // 0 to 19
  ball: number; // 1 to 6: which legal ball of the over this is, or would have been
  battingTeam: string;
  batter: string;
  nonStriker: string;
  bowler: string;
  runsBat: number;
  extras: number;
  extraType: ExtraType | null;
  legal: boolean;
  wicket: Wicket | null;
}

export interface Score {
  runs: number;
  wickets: number;
  overs: string; // "12.3" = 12 complete overs and 3 legal balls
  legalBalls: number;
  runRate: number;
  target: number | null;
  requiredRunRate: number | null;
}

export interface BatterLine {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  out: { kind: WicketKind; bowler: string } | null;
}

export interface BowlerLine {
  name: string;
  legalBalls: number;
  overs: string;
  runs: number;
  wickets: number;
  economy: number;
}

export interface FallOfWicket {
  wicket: number;
  runs: number;
  overs: string;
  playerOut: string;
}

export interface InningsCard {
  innings: InningsNumber;
  battingTeam: string;
  target: number | null;
  runs: number;
  wickets: number;
  legalBalls: number;
  extras: Record<ExtraType, number>;
  batters: BatterLine[]; // in the order they came in
  bowlers: BowlerLine[]; // in the order they first bowled
  fallOfWickets: FallOfWicket[];
  runsPerOver: number[];
  // Who faces the next ball. null means a new batter has to come in.
  striker: string | null;
  nonStriker: string | null;
  // Who is bowling the current over. null between overs.
  bowler: string | null;
  previousBowler: string | null;
}

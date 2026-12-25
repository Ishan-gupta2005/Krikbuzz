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

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'fan' | 'admin';
}

// One ball as sent on the WebSocket and returned by GET /balls.
export interface BallMessage extends Delivery {
  type: 'ball';
  seq: number; // per match, from 1, always +1, never resets
  matchId: string;
  cycle: number; // the demo match loops; each loop is a new cycle with a fresh score
  runs: number; // everything the team gained: runsBat + extras
  isWicket: boolean;
  score: Score; // the innings score after this ball
  commentary: string | null; // arrives later, in its own message
  commentarySource: 'ai' | 'template' | null;
  ts: string;
}

export type Bucket = '0-5' | '6-10' | '11+';

export interface Prediction {
  id: string;
  cycle: number;
  innings: InningsNumber;
  over: number;
  bucket: Bucket;
  actualRuns: number | null;
  points: number | null; // null until the over is finished
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
}

export interface ChatMessage {
  id: number;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

export interface InningsSummary {
  cycle: number;
  innings: InningsNumber;
  summary: string;
  highlights: string[]; // always 3
  source: 'ai' | 'template';
}

// Everything the server can send on the WebSocket. Only balls have a `seq` field.
export type ServerMessage =
  | BallMessage
  | { type: 'synced'; lastSeq: number } // replay is finished, live messages follow
  | { type: 'commentary'; ballSeq: number; text: string; source: 'ai' | 'template' }
  | { type: 'innings_summary'; summary: InningsSummary }
  | { type: 'chat'; message: ChatMessage }
  | { type: 'chat_deleted'; id: number }
  | { type: 'leaderboard'; top: LeaderboardEntry[] }; // sent when an over has been scored

export interface MatchSummary {
  id: string;
  title: string;
  teamA: string;
  teamB: string;
  status: 'live' | 'finished' | 'stopped';
  cycle: number;
  lastBall: BallMessage | null;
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

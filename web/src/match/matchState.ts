import { applyBall, newInnings } from '../../../shared/reducer.ts';
import type { BallMessage, ChatMessage, InningsCard, InningsSummary, LeaderboardEntry, ServerMessage } from '../../../shared/types.ts';
import type { SavedMatch } from './savedMatch.ts';

const BALLS_KEPT = 150;
const CHAT_KEPT = 200;

export interface MatchState {
  loaded: boolean;
  cycle: number;
  lastSeq: number; // the newest ball this browser has received
  scoredSeq: number; // the newest ball counted in `innings`
  innings: InningsCard[];
  balls: BallMessage[]; // for the feed, oldest first
  summaries: InningsSummary[];
  chat: ChatMessage[] | null; // null until the history is loaded
  leaderboard: LeaderboardEntry[] | null;
}

export type Action =
  | { type: 'restored'; saved: SavedMatch } // opened offline, with the last known score
  | { type: 'scorecard'; cycle: number; lastSeq: number; innings: InningsCard[]; feedFrom: number }
  | { type: 'summaries'; summaries: InningsSummary[] }
  | { type: 'chat_history'; messages: ChatMessage[] }
  | { type: 'lines'; balls: BallMessage[] } // commentary that was missed while offline
  | ServerMessage;

export const initialState: MatchState = {
  loaded: false, cycle: 0, lastSeq: 0, scoredSeq: 0, innings: [], balls: [], summaries: [], chat: null, leaderboard: null,
};

export function matchReducer(state: MatchState, action: Action): MatchState {
  switch (action.type) {
    case 'restored':
      return { ...state, ...action.saved, loaded: true };
    case 'scorecard':
      // The feed starts a few balls before the end of the scorecard, so the server is asked to
      // replay those. `scoredSeq` keeps them from being counted a second time.
      return {
        ...state,
        loaded: true,
        cycle: action.cycle,
        innings: action.innings,
        lastSeq: action.feedFrom,
        scoredSeq: action.lastSeq,
        balls: [],
      };
    case 'ball':
      if (action.seq <= state.lastSeq) return state; // already seen
      return {
        ...state,
        lastSeq: action.seq,
        balls: [...state.balls, action].slice(-BALLS_KEPT),
        ...(action.seq > state.scoredSeq && scoreBall(state, action)),
      };
    case 'commentary':
      return { ...state, balls: withLine(state.balls, action.ballSeq, action.text, action.source) };
    case 'lines':
      return {
        ...state,
        balls: action.balls.reduce(
          (balls, b) => (b.commentary ? withLine(balls, b.seq, b.commentary, b.commentarySource) : balls),
          state.balls,
        ),
      };
    case 'summaries':
      return { ...state, summaries: action.summaries };
    case 'innings_summary':
      return { ...state, summaries: [...state.summaries, action.summary] };
    case 'leaderboard':
      return { ...state, leaderboard: action.top };
    case 'chat_history':
      return { ...state, chat: mergeChat(action.messages, state.chat ?? []) };
    case 'chat':
      return { ...state, chat: mergeChat(state.chat ?? [], [action.message]) };
    case 'chat_deleted':
      return { ...state, chat: state.chat?.filter((message) => message.id !== action.id) ?? null };
    case 'synced':
      return state;
  }
}

// Uses the same scoring code as the server, so both always agree.
function scoreBall(state: MatchState, ball: BallMessage): Pick<MatchState, 'cycle' | 'innings' | 'scoredSeq'> {
  const innings = ball.cycle === state.cycle ? [...state.innings] : []; // a new cycle starts from zero
  const card = innings[ball.innings - 1] ?? newInnings(ball.innings, ball.battingTeam, ball.score.target);
  innings[ball.innings - 1] = applyBall(card, ball);
  return { cycle: ball.cycle, innings, scoredSeq: ball.seq };
}

function withLine(balls: BallMessage[], seq: number, text: string, source: BallMessage['commentarySource']) {
  return balls.map((ball) => (ball.seq === seq ? { ...ball, commentary: text, commentarySource: source } : ball));
}

function mergeChat(older: ChatMessage[], newer: ChatMessage[]): ChatMessage[] {
  const byId = new Map([...older, ...newer].map((message) => [message.id, message]));
  return [...byId.values()].sort((a, b) => a.id - b.id).slice(-CHAT_KEPT);
}

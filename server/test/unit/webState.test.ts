import { expect, test } from 'vitest';
import { buildScorecard } from '../../../shared/reducer.ts';
import { initialState, matchReducer, type MatchState } from '../../../web/src/match/matchState.ts';
import { nextOverOf } from '../../../web/src/match/overs.ts';
import { playMatch } from './seededMatch.ts';

const { balls, cards } = playMatch(5);

function load(upTo: number, feedFrom: number): MatchState {
  const innings = buildScorecard(balls.slice(0, upTo));
  return matchReducer(initialState, { type: 'scorecard', cycle: 1, lastSeq: upTo, innings, feedFrom });
}

test('replayed balls fill the feed but are not scored twice, live balls are scored', () => {
  let state = load(100, 80);
  for (const ball of balls.slice(80)) state = matchReducer(state, ball);
  expect(state.innings).toEqual(cards);
  expect(state.balls[0]!.seq).toBe(Math.max(81, balls.length - 149));
});

test('a ball that arrives twice is ignored', () => {
  const state = matchReducer(load(10, 10), balls[10]!);
  expect(matchReducer(state, balls[10]!)).toBe(state);
});

test('a new cycle starts a new scorecard', () => {
  const state = matchReducer(load(balls.length, balls.length), { ...balls[0]!, seq: balls.length + 1, cycle: 2 });
  expect(state.innings).toHaveLength(1);
  expect(state.innings[0]!.runs).toBe(balls[0]!.runs);
});

test('chat history and live messages merge without duplicates', () => {
  const message = (id: number) => ({ id, userId: 'u', userName: 'n', text: `m${id}`, createdAt: '' });
  let state = matchReducer(initialState, { type: 'chat', message: message(3) });
  state = matchReducer(state, { type: 'chat_history', messages: [message(2), message(3)] });
  expect(state.chat!.map((m) => m.id)).toEqual([2, 3]);
  expect(matchReducer(state, { type: 'chat_deleted', id: 2 }).chat!.map((m) => m.id)).toEqual([3]);
});

test('the next over to predict', () => {
  const lastOf = (innings: number) => balls.filter((b) => b.innings === innings).at(-1)!;
  expect(nextOverOf(balls[0]!)).toEqual({ innings: 1, over: 1 });
  expect(nextOverOf(lastOf(1))).toEqual({ innings: 2, over: 0 });
  expect(nextOverOf(lastOf(2))).toBeNull();
});

test('the saved score is shown offline, and a fresh scorecard replaces it', () => {
  const { balls } = playMatch(2);
  const cardAfter = (n: number) => ({ cycle: 1, lastSeq: n, innings: buildScorecard(balls.slice(0, n)) });
  const saved = { ...cardAfter(20), scoredSeq: 20, balls: balls.slice(0, 20), summaries: [] };
  const offline = matchReducer(initialState, { type: 'restored', saved });
  expect(offline).toMatchObject({ loaded: true, innings: saved.innings, lastSeq: 20 });
  const online = matchReducer(offline, { type: 'scorecard', ...cardAfter(60), feedFrom: 20 });
  expect(online).toMatchObject({ innings: cardAfter(60).innings, scoredSeq: 60, balls: [] });
});

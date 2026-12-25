import request from 'supertest';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { BallMessage } from '../../../shared/types.ts';
import { complete, hasLlm } from '../../src/ai/llm.ts';
import { isAbusive } from '../../src/ai/moderate.ts';
import { createApp } from '../../src/http/app.ts';
import { createTestMatch, createTestUser, playBalls } from './helpers.ts';

// The AI is replaced, so the tests decide what it says. By default it is down.
vi.mock('../../src/ai/llm.ts', () => ({ hasLlm: vi.fn(() => false), complete: vi.fn(async () => null) }));
vi.mock('../../src/ai/moderate.ts', () => ({ isAbusive: vi.fn(async () => false) }));
afterEach(() => {
  vi.useRealTimers();
  vi.mocked(hasLlm).mockReturnValue(false);
  vi.mocked(complete).mockResolvedValue(null);
  vi.mocked(isAbusive).mockResolvedValue(false);
});

const app = createApp();
const ask = async (matchId: string, question: unknown) => request(app).post(`/api/matches/${matchId}/ask`).send({ question });
const storedBalls = async (matchId: string): Promise<BallMessage[]> =>
  (await request(app).get(`/api/matches/${matchId}/balls`)).body.balls;

describe('ask the match', () => {
  test('with the AI down, the top scorer still comes from the stored balls', async () => {
    const live = await createTestMatch();
    await playBalls(live, 30);
    const best = Math.max(...live.innings[0]!.batters.map((b) => b.runs));
    const res = await ask(live.id, 'who is the top scorer?');
    expect(res.status).toBe(200);
    expect(res.body.grounded).toBe(true);
    expect(res.body.answer).toContain(` ${best} off `);
  });

  test('a correct AI answer is used, an invented one is replaced by the real figures', async () => {
    const live = await createTestMatch();
    await playBalls(live, 30);
    const { topScorer } = (await import('../../src/ai/facts.ts')).buildFacts(await storedBalls(live.id), ['Malabar Monsoons', 'Thar Tuskers']);
    const good = `So far it is ${topScorer!.name} on ${topScorer!.runs}.`;
    vi.mocked(complete).mockResolvedValue({ answerable: true, answer: good });
    expect((await ask(live.id, 'who is the top scorer?')).body).toEqual({ answer: good, grounded: true });

    vi.mocked(complete).mockResolvedValue({ answerable: true, answer: `${topScorer!.name} has 999 runs.` });
    const res = await ask(live.id, 'who is the top scorer?');
    expect(res.body.answer).not.toContain('999');
    expect(res.body.answer).toContain(`${topScorer!.runs} off`);
  });

  test('what the data cannot answer is refused', async () => {
    const live = await createTestMatch();
    await playBalls(live, 10);
    const refusal = { answer: "I can't answer that from this match's data.", grounded: false };
    expect((await ask(live.id, 'What did Kohli score yesterday?')).body).toEqual(refusal);
    vi.mocked(complete).mockResolvedValue({ answerable: true, answer: 'Thar Tuskers will win easily.' });
    expect((await ask(live.id, 'who will win?')).body).toEqual(refusal);
  });

  test('an empty or very long question is 400', async () => {
    const live = await createTestMatch();
    for (const question of ['', undefined, 'x'.repeat(301)]) expect((await ask(live.id, question)).status).toBe(400);
  });
});

describe('commentary', () => {
  test('with the AI down, every ball still gets a line', async () => {
    const live = await createTestMatch();
    await playBalls(live, 10);
    await expect.poll(async () => (await storedBalls(live.id)).every((b) => b.commentary)).toBe(true);
    expect((await storedBalls(live.id)).every((b) => b.commentarySource === 'template')).toBe(true);
  });

  test('balls are written in one AI call, and a line that is not true is replaced', async () => {
    const live = await createTestMatch();
    vi.mocked(hasLlm).mockReturnValue(true);
    await request(app).get(`/api/matches/${live.id}`); // somebody is following the match
    vi.mocked(complete).mockClear();
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const balls = await playBalls(live, 3);
    const line = (ball: BallMessage) => (ball.wicket ? 'That is a wicket!' : `${ball.bowler} to ${ball.batter}.`);
    vi.mocked(complete).mockResolvedValue({
      lines: [{ seq: 1, text: line(balls[0]!) }, { seq: 2, text: 'He moves to 150 with that shot.' }],
    });
    await vi.advanceTimersByTimeAsync(10_000);
    vi.useRealTimers();

    await expect.poll(async () => (await storedBalls(live.id)).every((b) => b.commentary)).toBe(true);
    expect((await storedBalls(live.id)).map((b) => b.commentarySource)).toEqual(['ai', 'template', 'template']);
    expect(complete).toHaveBeenCalledTimes(1);
  });
});

test('each innings ends with a stored summary, and an untrue AI summary is replaced', async () => {
  const live = await createTestMatch();
  vi.mocked(complete).mockResolvedValue({ summary: 'A total of 999 runs.', highlights: ['a', 'b', 'c'] });
  await request(app).get(`/api/matches/${live.id}`); // somebody is following the match
  while (live.innings.length < 2) await playBalls(live, 1);
  const summaries = async () => (await request(app).get(`/api/matches/${live.id}/summaries`)).body.summaries;
  await expect.poll(summaries).toHaveLength(1);
  const [summary] = await summaries();
  expect(summary).toMatchObject({ cycle: 1, innings: 1, source: 'template' });
  expect(summary.highlights).toHaveLength(3);
  expect(summary.summary).toContain(`${live.innings[0]!.runs}/${live.innings[0]!.wickets}`);
});

test('a message that only the AI recognises as abuse is 422', async () => {
  const { id } = await createTestMatch();
  const fan = await createTestUser();
  vi.mocked(isAbusive).mockResolvedValue(true);
  const res = await request(app).post(`/api/matches/${id}/chat`).set(fan.auth).send({ text: 'a cleverly hidden insult' });
  expect(res.status).toBe(422);
});

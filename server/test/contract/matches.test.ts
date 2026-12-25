import request from 'supertest';
import { describe, expect, test } from 'vitest';
import type { InningsCard } from '../../../shared/types.ts';
import { isMatchOver, loadLiveMatch, playBall } from '../../src/cricket/engine.ts';
import { applyBall, newInnings, toScore } from '../../src/cricket/reducer.ts';
import { getCycleBalls } from '../../src/db/balls.ts';
import { createApp } from '../../src/http/app.ts';
import { createTestMatch, playBalls } from './helpers.ts';

const app = createApp();

describe('match routes', () => {
  test('GET /matches lists matches with their latest ball', async () => {
    const live = await createTestMatch();
    const [ball] = await playBalls(live, 1);
    const res = await request(app).get('/api/matches');
    expect(res.status).toBe(200);
    expect(res.body.matches).toContainEqual(expect.objectContaining({ id: live.id, status: 'live', lastBall: ball }));
  });

  test('GET /balls?since returns every later ball, in order', async () => {
    const live = await createTestMatch();
    const balls = await playBalls(live, 10);
    const all = await request(app).get(`/api/matches/${live.id}/balls`);
    expect(all.body).toEqual({ balls });
    const some = await request(app).get(`/api/matches/${live.id}/balls?since=7`);
    expect(some.body.balls.map((b: { seq: number }) => b.seq)).toEqual([8, 9, 10]);
  });

  test('a bad since is 400 and an unknown match is 404', async () => {
    const live = await createTestMatch();
    expect((await request(app).get(`/api/matches/${live.id}/balls?since=abc`)).status).toBe(400);
    for (const path of ['', '/balls', '/scorecard']) {
      expect((await request(app).get(`/api/matches/nope${path}`)).status).toBe(404);
    }
  });

  test('GET /scorecard matches the live state', async () => {
    const live = await createTestMatch();
    await playBalls(live, 20);
    const res = await request(app).get(`/api/matches/${live.id}/scorecard`);
    expect(res.body).toEqual({ cycle: 1, lastSeq: 20, innings: live.innings });
  });
});

describe('engine', () => {
  test('a reloaded match continues from the same state and the next seq', async () => {
    const live = await createTestMatch();
    await playBalls(live, 30);
    const reloaded = await loadLiveMatch(live.id);
    expect(reloaded).toEqual(live);
    expect((await playBall(reloaded)).seq).toBe(31);
  });

  test('a ball that cannot be stored leaves the state unchanged', async () => {
    const live = await createTestMatch();
    await playBalls(live, 3);
    const stale = await loadLiveMatch(live.id);
    await playBall(live); // another writer takes seq 4
    const before = structuredClone(stale);
    await expect(playBall(stale)).rejects.toMatchObject({ code: '23505' });
    expect(stale).toEqual(before);
  });

  // Plays three whole matches, about 750 real database writes, so it gets more time than the default.
  test('over three cycles seq never breaks, stored scores are right and old balls are pruned', { timeout: 30_000 }, async () => {
    const live = await createTestMatch();
    const seqs: number[] = [];
    for (const cycle of [1, 2, 3]) {
      do seqs.push((await playBall(live)).seq);
      while (!isMatchOver(live));
      expect(live.cycle).toBe(cycle);

      // The score stored on every ball equals adding up all balls before it.
      let card: InningsCard | null = null;
      for (const ball of await getCycleBalls(live.id, cycle)) {
        if (card?.innings !== ball.innings) card = newInnings(ball.innings, ball.battingTeam, ball.score.target);
        card = applyBall(card, ball);
        expect(ball.score).toEqual(toScore(card));
      }
    }
    expect(seqs).toEqual(seqs.map((_, i) => i + 1));
    expect(await getCycleBalls(live.id, 1)).toEqual([]);
    expect(await getCycleBalls(live.id, 2)).not.toEqual([]);
  });
});

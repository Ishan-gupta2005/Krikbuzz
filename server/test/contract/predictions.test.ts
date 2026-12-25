import request from 'supertest';
import { describe, expect, test } from 'vitest';
import type { Prediction } from '../../../shared/types.ts';
import { loadLiveMatch, playBall, type LiveMatch } from '../../src/cricket/engine.ts';
import { insertPrediction } from '../../src/db/predictions.ts';
import { createApp } from '../../src/http/app.ts';
import { pointsFor } from '../../src/predictions/scoring.ts';
import { scoreFinishedOvers } from '../../src/predictions/service.ts';
import { createTestMatch, createTestUser, playBalls } from './helpers.ts';

const app = createApp();
type Fan = Awaited<ReturnType<typeof createTestUser>>;
const predict = (live: LiveMatch, fan: Fan, body: object) =>
  request(app).post(`/api/matches/${live.id}/predictions`).set(fan.auth).send(body);
const mine = async (live: LiveMatch, fan: Fan): Promise<Prediction[]> =>
  (await request(app).get(`/api/matches/${live.id}/predictions/me`).set(fan.auth)).body.predictions;

async function finishOver(live: LiveMatch, over: number) {
  while ((live.innings[0]?.legalBalls ?? 0) < (over + 1) * 6) await playBall(live);
}

describe('making a prediction', () => {
  test('the next over is accepted, a second one for it is 409', async () => {
    const live = await createTestMatch();
    await playBalls(live, 1);
    const fan = await createTestUser();
    const first = await predict(live, fan, { innings: 1, over: 1, bucket: '6-10' });
    expect(first.status).toBe(201);
    expect(first.body.prediction).toMatchObject({ innings: 1, over: 1, bucket: '6-10', points: null });
    const second = await predict(live, fan, { innings: 1, over: 1, bucket: '11+' });
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('ALREADY_PREDICTED');
  });

  test('ten equal requests at the same moment leave exactly one prediction', async () => {
    const live = await createTestMatch();
    const fan = await createTestUser();
    const results = await Promise.all(
      Array.from({ length: 10 }, () => predict(live, fan, { innings: 1, over: 3, bucket: '0-5' })),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(9);
    expect(await mine(live, fan)).toHaveLength(1);
  });

  test('an over is locked from its first ball, wide or not, and so are earlier overs', async () => {
    const live = await createTestMatch();
    const fan = await createTestUser();
    await finishOver(live, 0);
    expect((await predict(live, fan, { innings: 1, over: 1, bucket: '0-5' })).status).toBe(201);
    await playBall(live); // first ball of over 1
    const other = await createTestUser();
    for (const over of [0, 1]) {
      const res = await predict(live, other, { innings: 1, over, bucket: '0-5' });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('PREDICTION_LOCKED');
    }
    expect((await predict(live, other, { innings: 2, over: 0, bucket: '0-5' })).status).toBe(201);
  });

  test('no token is 401, a bad body is 400, an unknown match is 404', async () => {
    const live = await createTestMatch();
    const fan = await createTestUser();
    expect((await request(app).post(`/api/matches/${live.id}/predictions`).send({})).status).toBe(401);
    for (const body of [{}, { innings: 3, over: 1, bucket: '0-5' }, { innings: 1, over: 20, bucket: '0-5' }, { innings: 1, over: 1, bucket: '7' }]) {
      expect((await predict(live, fan, body)).status).toBe(400);
    }
    const res = await request(app).post('/api/matches/nope/predictions').set(fan.auth).send({ innings: 1, over: 1, bucket: '0-5' });
    expect(res.status).toBe(404);
  });
});

describe('scoring and leaderboard', () => {
  test('every bucket gets its points when the over ends, and the leaderboard is in order', async () => {
    const live = await createTestMatch();
    const buckets = ['0-5', '6-10', '11+'] as const;
    const fans = await Promise.all(buckets.map((bucket) => createTestUser(`Fan ${bucket}`)));
    for (const [i, bucket] of buckets.entries()) await predict(live, fans[i]!, { innings: 1, over: 0, bucket });

    await finishOver(live, 0);
    const runs = live.innings[0]!.runsPerOver[0]!;
    await expect.poll(async () => (await mine(live, fans[2]!))[0]!.points).not.toBeNull();
    for (const [i, bucket] of buckets.entries()) {
      expect((await mine(live, fans[i]!))[0]).toMatchObject({ actualRuns: runs, points: pointsFor(bucket, runs) });
    }

    const res = await request(app).get(`/api/matches/${live.id}/leaderboard`).set(fans[1]!.auth);
    const points = res.body.leaderboard.map((e: { points: number }) => e.points);
    expect(points).toEqual([...points].sort((a, b) => b - a));
    expect(res.body.leaderboard.map((e: { rank: number }) => e.rank)).toEqual([1, 2, 3]);
    expect(res.body.me).toMatchObject({ userId: fans[1]!.id, points: pointsFor('6-10', runs) });
    const guest = await request(app).get(`/api/matches/${live.id}/leaderboard`);
    expect(guest.body.me).toBeNull();
  });

  test('scoring twice changes nothing, and an over missed by a crash is caught up', async () => {
    const live = await createTestMatch();
    await finishOver(live, 0);
    const fan = await createTestUser();
    await insertPrediction({ matchId: live.id, userId: fan.id, innings: 1, over: 2, bucket: '6-10' });
    await finishOver(live, 2);
    const reloaded = await loadLiveMatch(live.id);
    await scoreFinishedOvers(live.id, reloaded.cycle, reloaded.innings);
    const [before] = await mine(live, fan);
    expect(before!.points).toBe(pointsFor('6-10', live.innings[0]!.runsPerOver[2]!));
    await scoreFinishedOvers(live.id, reloaded.cycle, reloaded.innings);
    expect(await mine(live, fan)).toEqual([before]);
  });
});

import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { runningMatches } from '../../src/cricket/engine.ts';
import { startLeading, stopLeading } from '../../src/cricket/runner.ts';
import { pool } from '../../src/db/pool.ts';
import { seed } from '../../src/db/seed.ts';
import { createApp } from '../../src/http/app.ts';
import { createTestUser } from './helpers.ts';

const app = createApp();

describe('POST /matches/:id/simulate', () => {
  const simulate = (id: string, token?: string, body: object = {}) => {
    const req = request(app).post(`/api/matches/${id}/simulate`).send(body);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  let admin: string;
  beforeAll(async () => {
    await pool.query('DELETE FROM matches'); // matches of other test files would count as running
    await seed();
    startLeading();
    const login = { email: 'admin@krikbuzz.test', password: 'admin-demo-123' };
    admin = (await request(app).post('/api/auth/login').send(login)).body.token;
  });
  afterAll(stopLeading);

  test('no token, a changed token and a token signed with another key are 401', async () => {
    expect((await simulate('demo')).status).toBe(401);
    expect((await simulate('demo', `${admin}x`)).status).toBe(401);
    expect((await simulate('demo', jwt.sign({ role: 'admin' }, 'some-other-secret-key'))).status).toBe(401);
  });

  test('a fan is 403', async () => {
    const fan = await createTestUser();
    const res = await request(app).post('/api/matches/demo/simulate').set(fan.auth);
    expect(res.status).toBe(403);
  });

  test('an admin can start the demo but never stop or restart it', async () => {
    expect((await simulate('demo', admin)).status).toBe(200);
    for (const action of ['stop', 'restart']) expect((await simulate('demo', admin, { action })).status).toBe(409);
  });

  test('an admin can create, stop and continue a match', async () => {
    const id = `sim-${randomUUID().slice(0, 8)}`;
    const started = await simulate(id, admin, { intervalMs: 500 });
    expect(started.body.match).toMatchObject({ id, status: 'live' });
    await expect.poll(async () => (await request(app).get(`/api/matches/${id}/balls`)).body.balls.length).toBeGreaterThan(0);

    const stopped = await simulate(id, admin, { action: 'stop' });
    expect(stopped.body.match.status).toBe('stopped');
    expect(runningMatches()).not.toContain(id);

    expect((await simulate(id, admin)).body.match.status).toBe('live');
    await simulate(id, admin, { action: 'stop' });
  });

  test('a fourth match at the same time is refused', async () => {
    const ids = [1, 2, 3, 4].map((n) => `cap-${n}-${randomUUID().slice(0, 6)}`);
    const statuses = [];
    for (const id of ids) statuses.push((await simulate(id, admin)).status);
    expect(statuses).toEqual([200, 200, 200, 409]);
  });
});

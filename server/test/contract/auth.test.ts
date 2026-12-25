import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { runningMatches, stopLoop } from '../../src/cricket/engine.ts';
import { seed } from '../../src/db/seed.ts';
import { createApp } from '../../src/http/app.ts';

const app = createApp();
const newEmail = () => `${randomUUID()}@Example.test`;
const signup = (body: object) => request(app).post('/api/auth/signup').send(body);
const login = (body: object) => request(app).post('/api/auth/login').send(body);

beforeAll(seed);

describe('sign up and log in', () => {
  test('sign-up returns a token and a fan, and the login works in any letter case', async () => {
    const email = newEmail();
    const created = await signup({ email, password: 'secret1', name: ' Asha ' });
    expect(created.status).toBe(201);
    expect(created.body).toEqual({
      token: expect.any(String),
      user: { id: expect.any(String), email: email.toLowerCase(), name: 'Asha', role: 'fan' },
    });

    const again = await login({ email: email.toUpperCase(), password: 'secret1' });
    expect(again.status).toBe(200);
    expect(again.body.user).toEqual(created.body.user);

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${again.body.token}`);
    expect(me.body).toEqual({ user: created.body.user });
  });

  test('a role in the sign-up body is ignored', async () => {
    const res = await signup({ email: newEmail(), password: 'secret1', name: 'Eve', role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('fan');
  });

  test('a duplicate email is 409, even when both arrive together', async () => {
    const body = { email: newEmail(), password: 'secret1', name: 'Twin' };
    const results = await Promise.all([signup(body), signup(body)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  test('a wrong password and an unknown email get the same answer', async () => {
    const email = newEmail();
    await signup({ email, password: 'secret1', name: 'Asha' });
    const wrong = await login({ email, password: 'nope-nope' });
    const unknown = await login({ email: newEmail(), password: 'secret1' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  test.each([{}, { email: 'x', password: 'secret1', name: 'A' }, { email: 'a@b.co', password: '123', name: 'A' }])(
    'bad sign-up %j is 400',
    async (body) => {
      const res = await signup(body);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('BAD_REQUEST');
    },
  );
});

describe('POST /matches/:id/simulate', () => {
  const simulate = (id: string, token?: string, body: object = {}) => {
    const req = request(app).post(`/api/matches/${id}/simulate`).send(body);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  let admin: string;
  beforeAll(async () => {
    admin = (await login({ email: 'admin@krikbuzz.test', password: 'admin-demo-123' })).body.token;
  });
  afterAll(() => runningMatches().forEach(stopLoop));

  test('no token, a changed token and a token signed with another key are 401', async () => {
    expect((await simulate('demo')).status).toBe(401);
    expect((await simulate('demo', `${admin}x`)).status).toBe(401);
    expect((await simulate('demo', jwt.sign({ role: 'admin' }, 'some-other-secret-key'))).status).toBe(401);
  });

  test('a fan is 403', async () => {
    const fan = await signup({ email: newEmail(), password: 'secret1', name: 'Fan' });
    expect((await simulate('demo', fan.body.token)).status).toBe(403);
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

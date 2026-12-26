import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, test } from 'vitest';
import { seed } from '../../src/db/seed.ts';
import { createUser, findUserById } from '../../src/db/users.ts';
import { createApp } from '../../src/http/app.ts';
import { createTestUser } from './helpers.ts';

const app = createApp();
const newEmail = () => `${randomUUID()}@Example.test`;
const signup = (body: object) => request(app).post('/api/auth/signup').send(body);
const login = (body: object) => request(app).post('/api/auth/login').send(body);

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

test('a start removes the fans of old smoke tests, and nobody else', async () => {
  const smoke = await createUser({ email: `smoke-${Date.now()}@example.test`, name: 'Smoke Test', passwordHash: 'unused' });
  const fan = await createTestUser('Smoke Test');
  await seed();
  expect(await findUserById(smoke!.id)).toBeNull();
  expect(await findUserById(fan.id)).not.toBeNull();
});

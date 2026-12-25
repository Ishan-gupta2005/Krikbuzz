import request from 'supertest';
import { expect, test } from 'vitest';
import { deleteOldChat, insertChatMessage } from '../../src/db/chat.ts';
import { seed } from '../../src/db/seed.ts';
import { createApp } from '../../src/http/app.ts';
import { createTestMatch, createTestUser } from './helpers.ts';

const app = createApp();
const url = (matchId: string) => `/api/matches/${matchId}/chat`;

test('a message is stored and returned, oldest first', async () => {
  const { id } = await createTestMatch();
  const fan = await createTestUser('Asha');
  for (const text of ['Hello', '  Great over!  ']) {
    const res = await request(app).post(url(id)).set(fan.auth).send({ text });
    expect(res.status).toBe(201);
    expect(res.body.message).toMatchObject({ userId: fan.id, userName: 'Asha', text: text.trim() });
  }
  const history = await request(app).get(url(id));
  expect(history.body.messages.map((m: { text: string }) => m.text)).toEqual(['Hello', 'Great over!']);
  const older = await request(app).get(`${url(id)}?before=${history.body.messages[1].id}`);
  expect(older.body.messages).toEqual([history.body.messages[0]]);
});

test('the sixth message within 10 seconds is 429 with Retry-After', async () => {
  const { id } = await createTestMatch();
  const fan = await createTestUser();
  const statuses = [];
  let last;
  for (let i = 1; i <= 6; i++) {
    last = await request(app).post(url(id)).set(fan.auth).send({ text: `message ${i}` });
    statuses.push(last.status);
  }
  expect(statuses).toEqual([201, 201, 201, 201, 201, 429]);
  expect(Number(last!.headers['retry-after'])).toBeGreaterThan(0);
});

test('abuse is 422 and is not stored', async () => {
  const { id } = await createTestMatch();
  const fan = await createTestUser();
  const res = await request(app).post(url(id)).set(fan.auth).send({ text: 'you are a fucking idiot' });
  expect(res.status).toBe(422);
  expect(res.body.code).toBe('MESSAGE_BLOCKED');
  expect((await request(app).get(url(id))).body.messages).toEqual([]);
});

test('no token is 401, empty or too long is 400, unknown match is 404', async () => {
  const { id } = await createTestMatch();
  const fan = await createTestUser();
  expect((await request(app).post(url(id)).send({ text: 'hi' })).status).toBe(401);
  for (const text of ['', '   ', 'x'.repeat(281), 5]) {
    expect((await request(app).post(url(id)).set(fan.auth).send({ text })).status).toBe(400);
  }
  expect((await request(app).post(url('nope')).set(fan.auth).send({ text: 'hi' })).status).toBe(404);
});

test('an admin can delete a message, a fan cannot', async () => {
  const { id } = await createTestMatch();
  const fan = await createTestUser();
  const message = await insertChatMessage(id, { id: fan.id, name: 'x' }, 'hello');
  const remove = (auth: { Authorization: string }) => request(app).delete(`${url(id)}/${message.id}`).set(auth);
  expect((await remove(fan.auth)).status).toBe(403);

  await seed();
  const login = { email: 'admin@krikbuzz.test', password: 'admin-demo-123' };
  const { token } = (await request(app).post('/api/auth/login').send(login)).body;
  const admin = { Authorization: `Bearer ${token}` };
  expect((await remove(admin)).status).toBe(204);
  expect((await remove(admin)).status).toBe(404);
  expect((await request(app).get(url(id))).body.messages).toEqual([]);
});

test('only the newest messages are kept', async () => {
  const { id } = await createTestMatch();
  const fan = await createTestUser();
  for (let i = 1; i <= 5; i++) await insertChatMessage(id, { id: fan.id, name: 'x' }, `m${i}`);
  await deleteOldChat(id, 2);
  expect((await request(app).get(url(id))).body.messages.map((m: { text: string }) => m.text)).toEqual(['m4', 'm5']);
});

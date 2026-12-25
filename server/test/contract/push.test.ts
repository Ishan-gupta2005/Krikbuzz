import request from 'supertest';
import { beforeEach, expect, test, vi } from 'vitest';
import { sendNotification } from 'web-push';
import type { BallMessage } from '../../../shared/types.ts';
import { listSubscriptions } from '../../src/db/pushSubscriptions.ts';
import { createApp } from '../../src/http/app.ts';
import { sendWicketAlerts } from '../../src/push/wicketAlerts.ts';
import { createTestMatch, playBalls } from './helpers.ts';

vi.mock('../../src/config.ts', async (original) => {
  const { config } = await original<typeof import('../../src/config.ts')>();
  return { config: { ...config, vapidPublicKey: 'public', vapidPrivateKey: 'private' } };
});
vi.mock('web-push', () => ({ sendNotification: vi.fn() }));
const send = vi.mocked(sendNotification);
beforeEach(() => void send.mockReset());

const app = createApp();
const keys = { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) };
const chrome = (name: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys });

async function matchWithWicket() {
  const live = await createTestMatch();
  const [ball] = await playBalls(live, 1);
  const wicket: BallMessage = { ...ball!, isWicket: true, wicket: { kind: 'bowled', playerOut: 'Kabir Sohoni' } };
  return { id: live.id, ball: { ...ball!, isWicket: false, wicket: null }, wicket };
}

test('a wicket sends one alert to each browser, any other ball sends none', async () => {
  const { id, ball, wicket } = await matchWithWicket();
  for (const name of ['one', 'two', 'two']) {
    expect((await request(app).post(`/api/matches/${id}/push`).send(chrome(name))).status).toBe(201);
  }
  await sendWicketAlerts(ball);
  expect(send).not.toHaveBeenCalled();
  await sendWicketAlerts(wicket);
  expect(send.mock.calls.map(([sub]) => sub.endpoint).sort()).toEqual([chrome('one').endpoint, chrome('two').endpoint]);
  expect(JSON.parse(String(send.mock.calls[0]![1])).title).toBe('Wicket! Kabir Sohoni, bowled');
});

test('a browser that is gone (410) is removed, one with a passing problem is kept', async () => {
  const { id, wicket } = await matchWithWicket();
  for (const name of ['gone', 'busy']) await request(app).post(`/api/matches/${id}/push`).send(chrome(name));
  send.mockImplementation(async (sub) => {
    throw Object.assign(new Error(), { statusCode: sub.endpoint.endsWith('gone') ? 410 : 500 });
  });
  await sendWicketAlerts(wicket);
  expect((await listSubscriptions(id)).map((sub) => sub.endpoint)).toEqual([chrome('busy').endpoint]);
});

test('alerts can be switched off', async () => {
  const { id } = await matchWithWicket();
  await request(app).post(`/api/matches/${id}/push`).send(chrome('one'));
  expect((await request(app).delete(`/api/matches/${id}/push`).send({ endpoint: chrome('one').endpoint })).status).toBe(204);
  expect(await listSubscriptions(id)).toEqual([]);
});

test.each([
  'http://localhost:3000/api/health',
  'https://evil.example/fcm.googleapis.com/',
  'https://fcm.googleapis.com.evil.example/x',
  'https://fcm.googleapis.com@evil.example/x',
])('the server refuses to send to %s', async (endpoint) => {
  const { id } = await createTestMatch();
  expect((await request(app).post(`/api/matches/${id}/push`).send({ endpoint, keys })).status).toBe(400);
});

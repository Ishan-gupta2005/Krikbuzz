import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { WebSocket, type WebSocketServer } from 'ws';
import type { ServerMessage } from '../../../shared/types.ts';
import { playBall } from '../../src/cricket/engine.ts';
import { insertBall } from '../../src/db/balls.ts';
import { pool } from '../../src/db/pool.ts';
import { createApp } from '../../src/http/app.ts';
import { attachWebSocket } from '../../src/realtime/socket.ts';
import { createTestMatch, createTestUser, playBalls } from './helpers.ts';

let server: Server;
let wss: WebSocketServer;

beforeAll(async () => {
  server = createServer(createApp());
  wss = attachWebSocket(server);
  await new Promise<void>((done) => server.listen(0, done));
});
afterAll(() => {
  for (const ws of wss.clients) ws.terminate();
  wss.close();
  server.close();
});

function connect(query: string) {
  const ws = new WebSocket(`ws://localhost:${(server.address() as AddressInfo).port}/ws?${query}`);
  const messages: ServerMessage[] = [];
  ws.on('message', (data) => messages.push(JSON.parse(String(data))));
  const closed = new Promise<number>((done) => ws.on('close', done));
  // Waits until the messages received so far satisfy a condition.
  const until = (condition: (all: ServerMessage[]) => boolean) =>
    expect.poll(() => condition(messages), { timeout: 10_000, interval: 5 }).toBe(true);
  const seqs = () => messages.flatMap((m) => (m.type === 'ball' ? [m.seq] : []));
  return { ws, messages, closed, until, seqs };
}
const isSynced = (all: ServerMessage[]) => all.some((m) => m.type === 'synced');

test('every fan of a match gets every ball, and only of that match', async () => {
  const live = await createTestMatch();
  const other = await createTestMatch();
  const fans = [1, 2, 3].map(() => connect(`matchId=${live.id}`));
  await Promise.all(fans.map((fan) => fan.until(isSynced)));

  await playBalls(other, 1);
  const balls = await playBalls(live, 5);
  for (const fan of fans) {
    await fan.until(() => fan.seqs().length === 5);
    expect(fan.messages.slice(1)).toEqual(balls);
  }
});

test('a reconnecting fan gets the missed balls in order, then the live ones', async () => {
  const live = await createTestMatch();
  await playBalls(live, 8);
  const fan = connect(`matchId=${live.id}&since=3`);
  await fan.until(isSynced);
  expect(fan.messages.map((m) => (m.type === 'ball' ? m.seq : m))).toEqual([4, 5, 6, 7, 8, { type: 'synced', lastSeq: 8 }]);
  await playBall(live);
  await fan.until(() => fan.seqs().includes(9));
  expect(fan.seqs()).toEqual([4, 5, 6, 7, 8, 9]);
});

test('no gap and no duplicate for fans who connect while balls are being played', async () => {
  const live = await createTestMatch();
  await playBalls(live, 5);
  const fans = [];
  for (let i = 0; i < 20; i++) {
    fans.push(connect(`matchId=${live.id}&since=2`));
    await playBall(live);
  }
  for (const fan of fans) {
    await fan.until(() => fan.seqs().at(-1) === 25);
    expect(fan.seqs()).toEqual(Array.from({ length: 23 }, (_, i) => i + 3));
  }
});

test('a crowd coming back to a running match does not touch the database', async () => {
  const live = await createTestMatch();
  await playBalls(live, 5);
  await connect(`matchId=${live.id}&since=0`).until(isSynced); // the first fan loads the balls into memory
  const query = vi.spyOn(pool, 'query');
  const fans = Array.from({ length: 20 }, () => connect(`matchId=${live.id}&since=2`));
  for (const fan of fans) await fan.until(isSynced);
  const queries = query.mock.calls.length;
  query.mockRestore();
  expect(fans.map((fan) => fan.seqs())).toEqual(fans.map(() => [3, 4, 5]));
  expect(queries).toBe(0);
});

test('after a restart, a whole crowd shares one read of the stored balls', async () => {
  const played = await playBalls(await createTestMatch(), 5);
  const { id } = await createTestMatch();
  for (const ball of played) await insertBall({ ...ball, matchId: id }); // stored, but not in memory
  const query = vi.spyOn(pool, 'query');
  const fans = Array.from({ length: 20 }, () => connect(`matchId=${id}&since=2`));
  for (const fan of fans) await fan.until(isSynced);
  const reads = query.mock.calls.filter(([sql]) => String(sql).includes('FROM balls')).length;
  query.mockRestore();
  expect(fans.map((fan) => fan.seqs())).toEqual(fans.map(() => [3, 4, 5]));
  expect(reads).toBe(1);
});

test('a ball that was stored but never published is filled in before the next one', async () => {
  const live = await createTestMatch();
  const [first] = await playBalls(live, 1);
  const fan = connect(`matchId=${live.id}`);
  await fan.until(isSynced);
  await insertBall({ ...first!, seq: 2 });
  live.lastSeq = 2;
  await playBall(live);
  await fan.until(() => fan.seqs().includes(3));
  expect(fan.seqs()).toEqual([2, 3]);
});

test('a fan who missed nothing is told their own seq, even when the server just started', async () => {
  const live = await createTestMatch();
  const fan = connect(`matchId=${live.id}&since=12`);
  await fan.until(isSynced);
  expect(fan.messages).toEqual([{ type: 'synced', lastSeq: 12 }]);
});

test('a chat message reaches the other fans, a blocked one does not', async () => {
  const live = await createTestMatch();
  const watcher = connect(`matchId=${live.id}`);
  await watcher.until(isSynced);
  const fan = await createTestUser('Asha');
  const send = (text: string) => request(server).post(`/api/matches/${live.id}/chat`).set(fan.auth).send({ text });
  await send('fuck off');
  const { message } = (await send('What a catch')).body;
  await watcher.until((all) => all.some((m) => m.type === 'chat'));
  expect(watcher.messages.slice(1)).toEqual([{ type: 'chat', message }]);
});

test('an unknown match closes with 1008', async () => {
  expect(await connect('matchId=nope').closed).toBe(1008);
});

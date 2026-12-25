import { expect, test } from 'vitest';
import type { BallMessage } from '../../../shared/types.ts';
import { deliver, newClient, replay, toOutgoing } from '../../src/realtime/client.ts';
import { parseSince } from '../../src/realtime/socket.ts';

const ball = (seq: number) => ({ type: 'ball', seq }) as BallMessage;

function fakeFan() {
  const received: (number | string)[] = [];
  const client = newClient((json) => {
    const message = JSON.parse(json);
    received.push(message.seq ?? message.type);
  });
  return { client, received };
}

test('balls that arrive during the replay come after the missed ones, with no gap or duplicate', async () => {
  const { client, received } = fakeFan();
  await replay(client, async () => {
    // Balls 5 and 6 are published while the missed balls are being read. The read sees 5 as well.
    deliver(client, toOutgoing(ball(5)));
    deliver(client, toOutgoing(ball(6)));
    return [ball(3), ball(4), ball(5)];
  });
  deliver(client, toOutgoing(ball(7)));
  expect(received).toEqual([3, 4, 5, 6, 7]);
});

test('nothing is sent before the replay is finished', async () => {
  const { client, received } = fakeFan();
  deliver(client, toOutgoing(ball(9)));
  expect(received).toEqual([]);
  await replay(client, async () => [ball(8)]);
  expect(received).toEqual([8, 9]);
});

test('other messages wait for the replay too', async () => {
  const { client, received } = fakeFan();
  deliver(client, toOutgoing({ type: 'synced', lastSeq: 1 }));
  await replay(client, async () => [ball(1)]);
  expect(received).toEqual([1, 'synced']);
});

test('since must be a whole number, anything else means live only', () => {
  expect(parseSince('0')).toBe(0);
  expect(parseSince('42')).toBe(42);
  for (const bad of [null, '', 'abc', '-1', '1.5', '99999999999']) expect(parseSince(bad)).toBeNull();
});

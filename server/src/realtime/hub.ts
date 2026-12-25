import type { BallMessage, ServerMessage } from '../../../shared/types.ts';
import { getBallsSince } from '../db/balls.ts';
import { deliver, replay, toOutgoing, type Client } from './client.ts';

const RECENT_BALLS = 600; // about 25 minutes of play, more than a whole cycle

interface Room {
  clients: Set<Client>;
  recent: BallMessage[]; // latest balls in memory, so most reconnects never touch the database
  lastSeq: number; // 0 until the first ball after boot
  queue: Promise<void>; // messages are handled one at a time, in order
}
const rooms = new Map<string, Room>();

function roomOf(matchId: string): Room {
  let room = rooms.get(matchId);
  if (!room) {
    room = { clients: new Set(), recent: [], lastSeq: 0, queue: Promise.resolve() };
    rooms.set(matchId, room);
  }
  return room;
}

// Sends a message to every fan of the match on this instance. Other files use bus.ts, which
// also reaches the other instances.
export function publishToFans(matchId: string, message: ServerMessage): void {
  const room = roomOf(matchId);
  room.queue = room.queue
    .then(() => (message.type === 'ball' ? publishBall(matchId, room, message) : fanOut(room, message)))
    .catch((err) => console.error(`Publish failed for match ${matchId}:`, err));
}

export function matchesWithFans(): string[] {
  return [...rooms].filter(([, room]) => room.clients.size > 0).map(([matchId]) => matchId);
}

async function publishBall(matchId: string, room: Room, ball: BallMessage): Promise<void> {
  if (ball.seq <= room.lastSeq) return; // already sent

  // A ball can be stored without arriving here: the database connection drops before the reply,
  // or Redis loses a message. The next ball reveals the hole, and it is filled from the log.
  if (room.lastSeq > 0 && ball.seq > room.lastSeq + 1) {
    const stored = await getBallsSince(matchId, room.lastSeq);
    for (const missing of stored.filter((b) => b.seq < ball.seq)) sendBall(room, missing);
  }
  sendBall(room, ball);
}

function sendBall(room: Room, ball: BallMessage): void {
  room.lastSeq = ball.seq;
  room.recent.push(ball);
  if (room.recent.length > RECENT_BALLS) room.recent.shift();
  fanOut(room, ball);
}

function fanOut(room: Room, message: ServerMessage): void {
  if (message.type === 'commentary') {
    // Keep the line with the ball in memory, so fans who reconnect get it too.
    const index = room.recent.findIndex((ball) => ball.seq === message.ballSeq);
    const ball = room.recent[index];
    if (ball) room.recent[index] = { ...ball, commentary: message.text, commentarySource: message.source };
  }
  const outgoing = toOutgoing(message);
  for (const client of room.clients) deliver(client, outgoing);
}

// `since` is the last seq the fan has seen. null means a new fan, who gets live balls only.
export async function join(matchId: string, client: Client, since: number | null): Promise<void> {
  const room = roomOf(matchId);
  // Register first, read second: see replay().
  room.clients.add(client);
  await replay(client, async () => (since === null ? [] : missedBalls(matchId, room, since)));
  // Right after a restart the room is empty, so a fan who missed nothing keeps their own seq.
  const lastSeq = Math.max(since ?? 0, client.lastSent, room.lastSeq);
  client.send(JSON.stringify({ type: 'synced', lastSeq } satisfies ServerMessage));
}

export function leave(matchId: string, client: Client): void {
  roomOf(matchId).clients.delete(client);
}

async function missedBalls(matchId: string, room: Room, since: number): Promise<BallMessage[]> {
  const oldest = room.recent[0];
  if (oldest && oldest.seq <= since + 1) return room.recent.filter((ball) => ball.seq > since);
  return getBallsSince(matchId, since);
}

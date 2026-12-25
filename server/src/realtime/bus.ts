import type { ServerMessage } from '../../../shared/types.ts';
import { INSTANCE_ID } from '../instance.ts';
import { publishToFans } from './hub.ts';
import { redis, subscriber } from './redis.ts';

// Carries messages to the fans of this instance and, through Redis, to those of the others.

// Orders between instances. Only the one that runs the simulator acts on start and stop.
export type Command =
  | { type: 'start'; matchId: string; intervalMs: number }
  | { type: 'stop'; matchId: string }
  | { type: 'followed'; matchId: string }; // somebody is watching this match here

const MATCH_CHANNEL = 'match:';
const COMMAND_CHANNEL = 'commands';
const commandHandlers: ((command: Command) => void)[] = [];

export function publish(matchId: string, message: ServerMessage): void {
  // Own fans first and directly, so they do not depend on Redis.
  publishToFans(matchId, message);
  sendToOthers(MATCH_CHANNEL + matchId, message);
}

export function sendCommand(command: Command): void {
  commandHandlers.forEach((handle) => handle(command));
  sendToOthers(COMMAND_CHANNEL, command);
}

export function onCommand(handle: (command: Command) => void): void {
  commandHandlers.push(handle);
}

// If this fails the ball is not lost: it is stored, and the other instances notice the missing
// seq when the next ball arrives, and load it from the database.
function sendToOthers(channel: string, content: ServerMessage | Command): void {
  redis?.publish(channel, JSON.stringify({ from: INSTANCE_ID, content })).catch(() => {});
}

function subscribe(): void {
  subscriber
    ?.psubscribe(`${MATCH_CHANNEL}*`, COMMAND_CHANNEL)
    .catch((err: Error) => console.error('Redis subscribe:', err.message));
}

export function listenToOthers(): void {
  if (!subscriber) return;
  subscriber.on('pmessage', (_pattern, channel, json) => {
    const { from, content } = JSON.parse(json);
    if (from === INSTANCE_ID) return; // Redis also returns our own messages
    if (channel === COMMAND_CHANNEL) commandHandlers.forEach((handle) => handle(content));
    else publishToFans(channel.slice(MATCH_CHANNEL.length), content);
  });
  // The connection opened when the server started, so "ready" may already be in the past.
  // The event comes again after every reconnect.
  if (subscriber.status === 'ready') subscribe();
  subscriber.on('ready', subscribe);
}

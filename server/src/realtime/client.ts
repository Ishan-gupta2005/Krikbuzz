import type { BallMessage, ServerMessage } from '../../../shared/types.ts';

// One connected fan. `send` hides the real socket, so this file can be tested without a network.
export interface Client {
  send: (json: string) => void;
  replaying: boolean;
  waiting: Outgoing[]; // live messages that arrived during the replay
  lastSent: number; // seq of the last ball sent to this fan
}

// A message turned into JSON once, then shared by every fan.
export interface Outgoing {
  seq: number | null; // null for anything that is not a ball
  json: string;
}

export function toOutgoing(message: ServerMessage): Outgoing {
  return { seq: message.type === 'ball' ? message.seq : null, json: JSON.stringify(message) };
}

export function newClient(send: Client['send']): Client {
  return { send, replaying: true, waiting: [], lastSent: 0 };
}

export function deliver(client: Client, message: Outgoing): void {
  if (client.replaying) {
    client.waiting.push(message);
    return;
  }
  sendOnce(client, message);
}

// Sends the missed balls first, then what arrived meanwhile, then switches to live.
//
// The race this avoids: a new ball is published while the missed balls are still being read
// from the database. The fan is already registered, so that ball waits in `waiting` (no gap),
// and if the database read also returned it, the seq check drops the copy (no duplicate).
export async function replay(client: Client, loadMissed: () => Promise<BallMessage[]>): Promise<void> {
  const missed = await loadMissed();
  // No `await` from here on, so nothing new can arrive in between.
  for (const ball of missed) sendOnce(client, toOutgoing(ball));
  for (const message of client.waiting) sendOnce(client, message);
  client.waiting = [];
  client.replaying = false;
}

function sendOnce(client: Client, { seq, json }: Outgoing): void {
  if (seq !== null) {
    if (seq <= client.lastSent) return;
    client.lastSent = seq;
  }
  client.send(json);
}

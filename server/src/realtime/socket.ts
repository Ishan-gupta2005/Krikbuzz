import type { Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { getMatch } from '../db/matches.ts';
import { newClient } from './client.ts';
import { isInMemory, join, leave } from './hub.ts';

const PING_EVERY_MS = 25_000;
const MAX_UNSENT_BYTES = 1_000_000;

// Handles GET /ws?matchId=<id>&since=<seq> on the same port as the HTTP API.
export function attachWebSocket(server: Server): WebSocketServer {
  // Fans only listen, so anything large they send is refused.
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== '/ws') {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
      connect(ws, url.searchParams).catch((err) => {
        console.error('WebSocket connect failed:', err);
        ws.close(1011, 'Server error'); // the fan reconnects and asks again
      });
    });
  });

  const heartbeat = startHeartbeat(wss);
  wss.on('close', () => clearInterval(heartbeat));
  return wss;
}

async function connect(ws: WebSocket, params: URLSearchParams): Promise<void> {
  ws.on('error', () => ws.terminate());

  const matchId = params.get('matchId') ?? '';
  if (!isInMemory(matchId) && !(await getMatch(matchId))) {
    ws.close(1008, 'Unknown match');
    return;
  }

  const client = newClient((json) => {
    if (ws.readyState !== ws.OPEN) return;
    // A fan too slow to keep up is dropped, so the unsent data does not fill the memory.
    // Nothing is lost: the reconnect replays what was missed.
    if (ws.bufferedAmount > MAX_UNSENT_BYTES) ws.terminate();
    else ws.send(json);
  });
  ws.on('close', () => leave(matchId, client));
  await join(matchId, client, parseSince(params.get('since')));
  // If the fan left during the replay, 'close' has already fired. Leaving twice is harmless.
  if (ws.readyState !== ws.OPEN) leave(matchId, client);
}

export function parseSince(value: string | null): number | null {
  return value !== null && /^\d{1,9}$/.test(value) ? Number(value) : null;
}

// A phone that loses signal does not close its socket. Sockets that miss a ping are closed here.
function startHeartbeat(wss: WebSocketServer): NodeJS.Timeout {
  const answered = new WeakSet<WebSocket>();
  wss.on('connection', (ws: WebSocket) => {
    answered.add(ws);
    ws.on('pong', () => answered.add(ws));
  });
  return setInterval(() => {
    for (const ws of wss.clients) {
      if (!answered.has(ws)) {
        ws.terminate();
        continue;
      }
      answered.delete(ws);
      ws.ping();
    }
  }, PING_EVERY_MS);
}

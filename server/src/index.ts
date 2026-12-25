import { createServer } from 'node:http';
import { config } from './config.ts';
import { startLoop, stopLoop } from './cricket/engine.ts';
import { createMatchIfMissing } from './db/matches.ts';
import { migrate } from './db/migrate.ts';
import { pool } from './db/pool.ts';
import { createApp } from './http/app.ts';
import { attachWebSocket } from './realtime/socket.ts';

await migrate(pool);
await createMatchIfMissing('demo', 'Malabar Monsoons vs Thar Tuskers');

const server = createServer(createApp());
const wss = attachWebSocket(server);
server.listen(config.port, () => console.log(`Listening on http://localhost:${config.port}`));

startLoop('demo', { intervalMs: config.simIntervalMs, repeat: true });

// The host sends SIGTERM when a new version is ready. Closing the sockets makes fans
// reconnect to the new instance at once, with their last seq.
process.on('SIGTERM', () => {
  console.log('Shutting down');
  stopLoop('demo');
  for (const ws of wss.clients) ws.close(1012, 'Server restarting');
  server.close();
  // One second for the close messages and any write in progress to finish.
  setTimeout(() => process.exit(0), 1000);
});

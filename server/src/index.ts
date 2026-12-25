import { createServer } from 'node:http';
import { config } from './config.ts';
import { runningMatches, startLoop, stopLoop } from './cricket/engine.ts';
import { listMatches } from './db/matches.ts';
import { migrate } from './db/migrate.ts';
import { pool } from './db/pool.ts';
import { seed } from './db/seed.ts';
import { createApp } from './http/app.ts';
import { attachWebSocket } from './realtime/socket.ts';

await migrate(pool);
await seed();

const server = createServer(createApp());
const wss = attachWebSocket(server);
server.listen(config.port, () => console.log(`Listening on http://localhost:${config.port}`));

// After a restart, every match that was being played carries on from its last stored ball.
for (const match of await listMatches()) {
  if (match.status === 'live') startLoop(match.id, config.simIntervalMs);
}

// The host sends SIGTERM when a new version is ready. Closing the sockets makes fans
// reconnect to the new instance at once, with their last seq.
process.on('SIGTERM', () => {
  console.log('Shutting down');
  runningMatches().forEach(stopLoop);
  for (const ws of wss.clients) ws.close(1012, 'Server restarting');
  server.close();
  // One second for the close messages and any write in progress to finish.
  setTimeout(() => process.exit(0), 1000);
});

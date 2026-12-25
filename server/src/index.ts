import { createServer } from 'node:http';
import { config } from './config.ts';
import { DEMO_ID } from './cricket/engine.ts';
import { migrate } from './db/migrate.ts';
import { pool } from './db/pool.ts';
import { seed } from './db/seed.ts';
import { createApp } from './http/app.ts';
import { listenToOthers } from './realtime/bus.ts';
import { loadRecent } from './realtime/hub.ts';
import { shareInterest } from './realtime/interest.ts';
import { giveUpLead, runElection } from './realtime/leader.ts';
import { attachWebSocket } from './realtime/socket.ts';

await migrate(pool);
await seed();
await loadRecent(DEMO_ID); // before the fans of the previous version come back

const server = createServer(createApp());
const wss = attachWebSocket(server);
server.listen(config.port, () => console.log(`Listening on http://localhost:${config.port}`));

listenToOthers();
shareInterest();
void runElection(); // the winner plays the matches

// The host sends SIGTERM when a new version is ready. Closing the sockets makes fans
// reconnect to the new instance at once, with their last seq.
process.on('SIGTERM', () => {
  console.log('Shutting down');
  void giveUpLead();
  for (const ws of wss.clients) ws.close(1012, 'Server restarting');
  server.close();
  // One second for the close messages and any write in progress to finish.
  setTimeout(() => process.exit(0), 1000);
});

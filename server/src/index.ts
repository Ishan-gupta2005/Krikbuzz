import { createServer } from 'node:http';
import { config } from './config.ts';
import { startLoop } from './cricket/engine.ts';
import { createMatchIfMissing } from './db/matches.ts';
import { migrate } from './db/migrate.ts';
import { pool } from './db/pool.ts';
import { createApp } from './http/app.ts';
import { attachWebSocket } from './realtime/socket.ts';

await migrate(pool);
await createMatchIfMissing('demo', 'Malabar Monsoons vs Thar Tuskers');

const server = createServer(createApp());
attachWebSocket(server);
server.listen(config.port, () => console.log(`Listening on http://localhost:${config.port}`));

startLoop('demo', { intervalMs: config.simIntervalMs, repeat: true });

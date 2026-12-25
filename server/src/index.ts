import { createServer } from 'node:http';
import { config } from './config.ts';
import { migrate } from './db/migrate.ts';
import { pool } from './db/pool.ts';
import { createApp } from './http/app.ts';

await migrate(pool);

const server = createServer(createApp());
server.listen(config.port, () => console.log(`Listening on http://localhost:${config.port}`));

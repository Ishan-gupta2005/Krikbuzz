import pg from 'pg';
import { config } from '../config.ts';

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  // The hosted free tier allows few connections, so the pool stays small.
  max: 5,
  // A query that hangs must fail, otherwise it would freeze the ball loop.
  connectionTimeoutMillis: 5_000,
  query_timeout: 5_000,
  // Hosted poolers use a private certificate authority, so traffic is encrypted
  // but the certificate chain is not checked.
  ssl: config.databaseSsl ? { rejectUnauthorized: false } : undefined,
});

// Without a listener, an idle connection dropped by the server would crash Node.
pool.on('error', (err) => console.error('Idle database connection failed:', err.message));

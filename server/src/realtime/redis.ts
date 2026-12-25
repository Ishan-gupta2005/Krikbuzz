import { Redis } from 'ioredis';
import { config } from '../config.ts';

// Redis is optional. Without REDIS_URL both are null and the app runs as a single instance.
// Two connections, because one that has subscribed cannot send other commands.
export const redis = connect();
export const subscriber = connect();

function connect(): Redis | null {
  if (!config.redisUrl) return null;
  const client = new Redis(config.redisUrl, {
    // Fail at once while disconnected. A message sent minutes late would be useless.
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 5000,
    commandTimeout: 2000,
    retryStrategy: (attempt) => Math.min(attempt * 500, 5000),
  });
  let reported = false; // one line per outage, not one per retry
  client.on('error', (err) => {
    if (!reported) console.error('Redis is not reachable:', err);
    reported = true;
  });
  client.on('ready', () => (reported = false));
  return client;
}

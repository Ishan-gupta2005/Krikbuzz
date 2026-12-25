import { randomUUID } from 'node:crypto';
import { createRateLimiter } from '../rateLimiter.ts';
import { redis } from './redis.ts';

export interface SharedLimiter {
  hit: (key: string) => Promise<number>; // 0 if allowed, otherwise the seconds to wait
}

// The same sliding window as rateLimiter.ts, kept in a sorted set: one entry per attempt, sorted
// by time. It runs inside Redis as one step, so two instances cannot both let the last one in.
const SLIDING_WINDOW = `
  local time = redis.call('time')
  local now = time[1] * 1000 + math.floor(time[2] / 1000)
  local window, limit = tonumber(ARGV[1]), tonumber(ARGV[2])
  redis.call('zremrangebyscore', KEYS[1], 0, now - window)
  if redis.call('zcard', KEYS[1]) >= limit then
    local oldest = redis.call('zrange', KEYS[1], 0, 0, 'withscores')[2]
    return math.ceil((oldest + window - now) / 1000)
  end
  redis.call('zadd', KEYS[1], now, ARGV[3])
  redis.call('pexpire', KEYS[1], window)
  return 0`;

// Counts across all instances. Without Redis, or while it is down, each instance counts for itself.
export function createSharedLimiter(name: string, limit: number, windowMs: number): SharedLimiter {
  const local = createRateLimiter(limit, windowMs);
  return {
    async hit(key) {
      if (!redis) return local.hit(key);
      try {
        return Number(await redis.eval(SLIDING_WINDOW, 1, `limit:${name}:${key}`, windowMs, limit, randomUUID()));
      } catch {
        return local.hit(key);
      }
    },
  };
}

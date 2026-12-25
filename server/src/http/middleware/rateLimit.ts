import type { Response } from 'express';
import type { SharedLimiter } from '../../realtime/sharedLimiter.ts';
import { HttpError } from './error.ts';

// Answers 429 with a Retry-After header when the limit is reached.
export async function enforceLimit(limiter: SharedLimiter, key: string, res: Response, message: string): Promise<void> {
  const waitSeconds = await limiter.hit(key);
  if (waitSeconds === 0) return;
  res.set('Retry-After', String(waitSeconds));
  throw new HttpError(429, 'RATE_LIMITED', `${message} Try again in ${waitSeconds} s.`);
}

import type { Response } from 'express';
import type { RateLimiter } from '../../rateLimiter.ts';
import { HttpError } from './error.ts';

// Answers 429 with a Retry-After header when the limit is reached.
export function enforceLimit(limiter: RateLimiter, key: string, res: Response, message: string): void {
  const waitSeconds = limiter.hit(key);
  if (waitSeconds === 0) return;
  res.set('Retry-After', String(waitSeconds));
  throw new HttpError(429, 'RATE_LIMITED', `${message} Try again in ${waitSeconds} s.`);
}

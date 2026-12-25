export interface RateLimiter {
  // Counts one attempt. Returns 0 if it is allowed, otherwise the seconds to wait.
  hit: (key: string) => number;
}

// Sliding window: at most `limit` attempts in any period of `windowMs`. Unlike counting per
// fixed clock window, this does not allow a double burst around the change of window.
// `now` can be replaced, so tests do not have to wait.
export function createRateLimiter(limit: number, windowMs: number, now = Date.now): RateLimiter {
  const attempts = new Map<string, number[]>(); // key -> times of the allowed attempts

  // Forgets users who have gone quiet, so the map does not grow forever.
  function sweep(time: number) {
    for (const [key, times] of attempts) {
      if (time - times.at(-1)! >= windowMs) attempts.delete(key);
    }
  }

  return {
    hit(key) {
      const time = now();
      if (attempts.size > 10_000) sweep(time);
      const recent = (attempts.get(key) ?? []).filter((t) => time - t < windowMs);
      if (recent.length >= limit) return Math.ceil((recent[0]! + windowMs - time) / 1000);
      attempts.set(key, [...recent, time]);
      return 0;
    },
  };
}

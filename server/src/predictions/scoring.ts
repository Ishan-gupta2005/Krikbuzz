import type { Bucket } from '../../../shared/types.ts';

export const BUCKETS: Bucket[] = ['0-5', '6-10', '11+'];

export function bucketOf(runs: number): Bucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

// 10 for the right bucket, 3 for the one next to it, otherwise nothing.
export function pointsFor(predicted: Bucket, actualRuns: number): number {
  const distance = Math.abs(BUCKETS.indexOf(predicted) - BUCKETS.indexOf(bucketOf(actualRuns)));
  if (distance === 0) return 10;
  return distance === 1 ? 3 : 0;
}

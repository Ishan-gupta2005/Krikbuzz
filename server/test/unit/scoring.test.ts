import { expect, test } from 'vitest';
import { newInnings } from '../../src/cricket/reducer.ts';
import { bucketOf, pointsFor } from '../../src/predictions/scoring.ts';
import { isOverFinished } from '../../src/predictions/service.ts';

test.each([[0, '0-5'], [5, '0-5'], [6, '6-10'], [10, '6-10'], [11, '11+'], [36, '11+']])('%i runs is %s', (runs, bucket) => {
  expect(bucketOf(runs)).toBe(bucket);
});

test('10 for the right bucket, 3 for the next one, 0 for two away', () => {
  expect(pointsFor('0-5', 4)).toBe(10);
  expect(pointsFor('6-10', 4)).toBe(3);
  expect(pointsFor('6-10', 15)).toBe(3);
  expect(pointsFor('11+', 4)).toBe(0);
  expect(pointsFor('0-5', 15)).toBe(0);
});

test('an over is finished after six legal balls, or when the innings ends', () => {
  const card = newInnings(1, 'A', null);
  expect(isOverFinished({ ...card, legalBalls: 11 }, 1)).toBe(false);
  expect(isOverFinished({ ...card, legalBalls: 12 }, 1)).toBe(true);
  expect(isOverFinished({ ...card, legalBalls: 8, wickets: 10 }, 1)).toBe(true);
});

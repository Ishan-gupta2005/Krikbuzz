import { describe, expect, test } from 'vitest';
import type { Delivery } from '../../../shared/types.ts';
import { applyBall, buildScorecard, formatOvers, isInningsOver, newInnings, toScore } from '../../src/cricket/reducer.ts';

const dot: Delivery = {
  innings: 1, over: 0, ball: 1, battingTeam: 'A', batter: 'Ann', nonStriker: 'Bea', bowler: 'Cid',
  runsBat: 0, extras: 0, extraType: null, legal: true, wicket: null,
};
const start = newInnings(1, 'A', null);
const after = (...balls: Partial<Delivery>[]) => balls.reduce((card, b) => applyBall(card, { ...dot, ...b }), start);
const line = (card: ReturnType<typeof after>, name: string) => card.batters.find((b) => b.name === name)!;

describe('extras', () => {
  test('a wide adds a run but is not a legal ball or a ball faced', () => {
    const card = after({ extraType: 'wide', extras: 1, legal: false });
    expect(card).toMatchObject({ runs: 1, legalBalls: 0, extras: { wide: 1 } });
    expect(line(card, 'Ann')).toMatchObject({ runs: 0, balls: 0 });
    expect(card.bowlers[0]).toMatchObject({ runs: 1, legalBalls: 0 });
  });

  test('a no-ball counts as faced and runs off the bat go to the batter', () => {
    const card = after({ extraType: 'noball', extras: 1, runsBat: 4, legal: false });
    expect(card).toMatchObject({ runs: 5, legalBalls: 0, extras: { noball: 1 } });
    expect(line(card, 'Ann')).toMatchObject({ runs: 4, balls: 1, fours: 1 });
    expect(card.bowlers[0]!.runs).toBe(5);
  });

  test.each(['bye', 'legbye'] as const)('a %s is legal, not the batter\'s and not charged to the bowler', (extraType) => {
    const card = after({ extraType, extras: 2 });
    expect(card).toMatchObject({ runs: 2, legalBalls: 1 });
    expect(line(card, 'Ann')).toMatchObject({ runs: 0, balls: 1 });
    expect(card.bowlers[0]).toMatchObject({ runs: 0, legalBalls: 1 });
  });
});

describe('strike', () => {
  test('changes on odd runs and stays on even runs', () => {
    expect(after({ runsBat: 1 }).striker).toBe('Bea');
    expect(after({ runsBat: 2 }).striker).toBe('Ann');
  });

  test('the penalty run of a wide does not change it, a run taken on the wide does', () => {
    expect(after({ extraType: 'wide', extras: 1, legal: false }).striker).toBe('Ann');
    expect(after({ extraType: 'wide', extras: 2, legal: false }).striker).toBe('Bea');
  });

  test('changes at the end of an over, and a single off the last ball keeps it', () => {
    const five = [{}, {}, {}, {}, {}];
    expect(after(...five, {}).striker).toBe('Bea');
    expect(after(...five, { runsBat: 1 }).striker).toBe('Ann');
  });

  test('a wide straight after an over does not end the over again', () => {
    const card = after({}, {}, {}, {}, {}, {}, { over: 1, batter: 'Bea', nonStriker: 'Ann', extraType: 'wide', extras: 1, legal: false });
    expect(card.striker).toBe('Bea');
    expect(card.bowler).toBe('Cid');
  });
});

describe('wickets', () => {
  test('the bowler gets a bowled but not a run out', () => {
    expect(after({ wicket: { kind: 'bowled', playerOut: 'Ann' } }).bowlers[0]!.wickets).toBe(1);
    expect(after({ wicket: { kind: 'run out', playerOut: 'Ann' } }).bowlers[0]!.wickets).toBe(0);
  });

  test('leaves an empty end for the batter who is out', () => {
    const card = after({ wicket: { kind: 'run out', playerOut: 'Bea' } });
    expect(card).toMatchObject({ wickets: 1, striker: 'Ann', nonStriker: null });
    expect(card.fallOfWickets).toEqual([{ wicket: 1, runs: 0, overs: '0.1', playerOut: 'Bea' }]);
  });
});

describe('innings and score', () => {
  test('overs count legal balls only', () => {
    expect(formatOvers(75)).toBe('12.3');
    expect(formatOvers(0)).toBe('0.0');
  });

  test('run rate is 0 before a legal ball, then runs per over to 2 decimals', () => {
    expect(toScore({ runs: 5, wickets: 0, legalBalls: 0, target: null }).runRate).toBe(0);
    expect(toScore({ runs: 98, wickets: 3, legalBalls: 75, target: null }).runRate).toBe(7.84);
  });

  test('a chase has a required rate', () => {
    expect(toScore({ runs: 100, wickets: 3, legalBalls: 60, target: 161 }).requiredRunRate).toBe(6.1);
  });

  test('ends on 20 overs, 10 wickets or reaching the target', () => {
    expect(isInningsOver({ ...start, legalBalls: 120 })).toBe(true);
    expect(isInningsOver({ ...start, wickets: 10 })).toBe(true);
    expect(isInningsOver({ ...start, target: 50, runs: 50 })).toBe(true);
    expect(isInningsOver({ ...start, target: 50, runs: 49 })).toBe(false);
  });

  test('the second innings chases the first score plus one', () => {
    const cards = buildScorecard([{ ...dot, runsBat: 6 }, { ...dot, innings: 2, battingTeam: 'B' }]);
    expect(cards.map((c) => c.target)).toEqual([null, 7]);
  });

  test('applyBall does not change the card it was given', () => {
    const before = structuredClone(start);
    applyBall(start, dot);
    expect(start).toEqual(before);
  });
});

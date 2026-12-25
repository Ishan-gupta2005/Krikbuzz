import { expect, test } from 'vitest';
import { buildScorecard } from '../../src/cricket/reducer.ts';
import { playMatch } from './seededMatch.ts';

const matches = Array.from({ length: 50 }, (_, seed) => playMatch(seed));

test('the same seed gives the same match', () => {
  expect(playMatch(7)).toEqual(matches[7]);
});

test('50 full matches obey the limits of a T20 innings', () => {
  for (const card of matches.flatMap((m) => m.cards)) {
    expect(card.wickets).toBeLessThanOrEqual(10);
    expect(card.legalBalls).toBeLessThanOrEqual(120);
    expect(card.batters.length).toBeLessThanOrEqual(11);
    for (const bowler of card.bowlers) expect(bowler.legalBalls).toBeLessThanOrEqual(24);
  }
});

test('one bowler per over, never the same bowler in two overs running', () => {
  for (const { balls } of matches) {
    for (const innings of [1, 2]) {
      const byOver: string[] = [];
      for (const ball of balls.filter((b) => b.innings === innings)) {
        expect(byOver[ball.over] ?? ball.bowler).toBe(ball.bowler);
        byOver[ball.over] = ball.bowler;
      }
      byOver.forEach((name, over) => expect(name).not.toBe(byOver[over - 1]));
    }
  }
});

test('totals add up: batters plus extras, overs, and bowlers plus byes', () => {
  const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
  for (const card of matches.flatMap((m) => m.cards)) {
    const { wide, noball, bye, legbye } = card.extras;
    expect(sum(card.batters.map((b) => b.runs)) + wide + noball + bye + legbye).toBe(card.runs);
    expect(sum(card.runsPerOver)).toBe(card.runs);
    expect(sum(card.bowlers.map((b) => b.runs)) + bye + legbye).toBe(card.runs);
    expect(card.batters.filter((b) => b.out)).toHaveLength(card.wickets);
  }
});

test('a batter who is out never bats again', () => {
  for (const { balls } of matches) {
    const out = new Set<string>();
    for (const ball of balls) {
      expect(out.has(ball.batter) || out.has(ball.nonStriker)).toBe(false);
      if (ball.wicket) out.add(ball.wicket.playerOut);
    }
  }
});

test('rebuilding from the ball list gives the same scorecard as playing it live', () => {
  for (const { balls, cards } of matches) expect(buildScorecard(balls)).toEqual(cards);
});

test('scores look like T20 scores', () => {
  const firstInnings = matches.map((m) => m.cards[0]!.runs);
  const average = firstInnings.reduce((a, b) => a + b, 0) / firstInnings.length;
  expect(average).toBeGreaterThan(130);
  expect(average).toBeLessThan(190);
});

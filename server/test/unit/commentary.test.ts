import { describe, expect, test } from 'vitest';
import type { BallMessage } from '../../../shared/types.ts';
import { isTrueToBall } from '../../src/ai/commentaryCheck.ts';
import { templateCommentary } from '../../src/ai/templates.ts';
import { playMatch } from './seededMatch.ts';

const base = playMatch(1).balls[0]!;
const four: BallMessage = {
  ...base, batter: 'Kabir Sohoni', nonStriker: 'Omkar Phalke', bowler: 'Dhruv Meghwal',
  runs: 4, runsBat: 4, extras: 0, extraType: null, wicket: null, isWicket: false,
  score: { ...base.score, runs: 87, wickets: 3, overs: '10.2' },
};
const caught: BallMessage = {
  ...four, runs: 0, runsBat: 0, isWicket: true, wicket: { kind: 'caught', playerOut: 'Kabir Sohoni' },
};

describe('AI commentary is accepted only when the ball supports it', () => {
  test.each([
    [four, 'Kabir Sohoni smashes Dhruv Meghwal for FOUR!'],
    [four, 'What a shot from Sohoni, 87/3 now.'],
    [caught, 'Meghwal strikes! Sohoni is caught and has to walk.'],
  ])('accepts %#', (ball, text) => expect(isTrueToBall(text, ball)).toBe(true));

  test.each([
    ['a wrong score', four, 'Sohoni finds the rope, 91/3 now.'],
    ['a six that was a four', four, 'SIX! Sohoni goes big.'],
    ['a number in words', four, 'Sohoni moves to fifty with a FOUR.'],
    ['a milestone', four, 'A century for Sohoni!'],
    ['a wicket that did not fall', four, 'Sohoni is out!'],
    ['a player who is not involved', four, 'Velankar hits a FOUR.'],
    ['a field position', four, 'Sohoni drives through cover for FOUR.'],
    ['a speed', four, 'FOUR off a 145 kmph ball.'],
    ['another ball', four, 'Another FOUR from Sohoni!'],
    ['the wrong way out', caught, 'Sohoni is clean bowled!'],
    ['no mention of the wicket', caught, 'Meghwal runs in to Sohoni.'],
    ['two lines', four, 'FOUR!\nGreat.'],
    ['too much text', four, 'FOUR! '.repeat(30)],
    ['nothing', four, ' '],
  ])('refuses %s', (_, ball, text) => expect(isTrueToBall(text, ball)).toBe(false));
});

test('every ball of 20 matches gets a complete template line that passes the same check', () => {
  for (let seed = 0; seed < 20; seed++) {
    for (const ball of playMatch(seed).balls) {
      const line = templateCommentary(ball);
      expect(line).not.toMatch(/[{}]|undefined/);
      expect([line, isTrueToBall(line, ball)]).toEqual([line, true]);
    }
  }
});

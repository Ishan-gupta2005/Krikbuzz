import { describe, expect, test } from 'vitest';
import { isGrounded } from '../../src/ai/answerCheck.ts';
import { answerByRule } from '../../src/ai/answerRules.ts';
import { buildFacts } from '../../src/ai/facts.ts';
import { extractJson } from '../../src/ai/llm.ts';
import { templateSummary } from '../../src/ai/summary.ts';
import { MALABAR, THAR } from '../../src/cricket/teams.ts';
import { playMatch } from './seededMatch.ts';

const teams: [string, string] = [MALABAR.name, THAR.name];
const { balls, cards } = playMatch(3);
const midChase = balls.slice(0, balls.length - 40);
const facts = buildFacts(midChase, teams);
const now = facts.innings[1]!;
const top = facts.topScorer!;

describe('fact sheet', () => {
  test('top scorer and best bowler are the real maximum of the whole match', () => {
    const all = buildFacts(balls, teams);
    expect(all.topScorer!.runs).toBe(Math.max(...cards.flatMap((c) => c.batters.map((b) => b.runs))));
    expect(all.bestBowler!.wickets).toBe(Math.max(...cards.flatMap((c) => c.bowlers.map((b) => b.wickets))));
    expect(all.result).toMatch(/won by \d+ (runs|wickets)|tied/);
    expect(facts.result).toBeNull();
  });

  test('runs needed and balls left', () => {
    expect(now.runsNeeded).toBe(now.target! - Number(now.score.split('/')[0]));
    expect(buildFacts([], teams)).toMatchObject({ innings: [], topScorer: null });
  });
});

describe('rules', () => {
  const ask = (question: string) => answerByRule(question, facts)?.answer;
  test('answer the common questions from the facts', () => {
    expect(ask('Who is the top scorer?')).toContain(`${top.name} is the top scorer`);
    expect(ask('who has scored the most runs')).toContain(String(top.runs));
    expect(ask('Best bowler?')).toContain(facts.bestBowler!.name);
    expect(ask("What's the score?")).toContain(now.score);
    expect(ask('current run rate')).toContain(String(now.runRate));
    expect(ask('What is the required run rate?')).toContain(String(now.requiredRunRate));
    expect(ask('Who is batting?')).toContain(facts.battingNow!.striker);
    expect(ask('how many runs came in the last over?')).toMatch(/^Over \d+ went for \d+ runs/);
    expect(ask('top scorer for Malabar')).toContain(facts.innings[0]!.topScorer!.name);
    expect(ask(`How many runs has ${top.name} scored?`)).toContain(`${top.runs} off ${top.balls}`);
    expect(ask('who won?')).toBe('The match is still being played.');
  });

  test.each(['Who will win?', 'Who will be the top scorer?', 'What is the weather like?', 'Tell me a joke', 'Highest score ever in the IPL?'])(
    'leave %j alone',
    (question) => expect(ask(question)).toBeUndefined(),
  );
});

describe('AI answers are checked against the facts', () => {
  const known = answerByRule('Who is the top scorer?', facts);
  const second = facts.innings[0]!.batters.find((b) => b.name !== top.name && b.runs !== top.runs && b.runs > 20)!;

  test('a correct answer passes', () => {
    expect(isGrounded(`${top.name} leads with ${top.runs} runs from ${top.balls} balls.`, facts, known)).toBe(true);
  });

  test.each([
    ['an invented number', `${top.name} leads with 173 runs.`],
    ['an invented number in words', `${top.name} has hit nineteen sixes.`],
    ["another player's number", `${second.name} has scored ${top.runs} runs.`],
    ['a prediction', `${MALABAR.name} will win this match.`],
    ['a real-world player', 'The top scorer is Virat Kohli.'],
    ['no fact at all', 'The pitch looks dry today.'],
    ['an empty answer', ' '],
  ])('refuses %s', (_, answer) => expect(isGrounded(answer, facts, null)).toBe(false));

  test('refuses a true sentence that answers the question wrongly', () => {
    const wrong = `${second.name} is the top scorer with ${second.runs} runs.`;
    expect(isGrounded(wrong, facts, null)).toBe(true); // the numbers alone cannot tell
    expect(isGrounded(wrong, facts, known)).toBe(false); // the rule can
  });
});

test('JSON is found inside a code fence', () => {
  expect(extractJson('Sure!\n```json\n{"a": 1}\n```')).toEqual({ a: 1 });
  expect(() => extractJson('no json here')).toThrow();
});

test('the template summary of 20 matches is complete and passes the same check', () => {
  for (let seed = 0; seed < 20; seed++) {
    const full = buildFacts(playMatch(seed).balls, teams);
    for (const innings of full.innings) {
      const { summary, highlights } = templateSummary(innings, full);
      expect(highlights).toHaveLength(3);
      for (const line of [summary, ...highlights]) {
        expect(line).not.toMatch(/undefined|null/);
        expect([line, isGrounded(line, full, null)]).toEqual([line, true]);
      }
    }
  }
});

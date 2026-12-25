import { z } from 'zod';
import type { BallMessage, InningsNumber, InningsSummary } from '../../../shared/types.ts';
import { getCycleBalls } from '../db/balls.ts';
import { getMatch } from '../db/matches.ts';
import { insertSummary } from '../db/summaries.ts';
import { publish } from '../realtime/bus.ts';
import { isFollowed } from '../realtime/interest.ts';
import { isGrounded } from './answerCheck.ts';
import { buildFacts, type InningsFacts, type MatchFacts } from './facts.ts';
import { complete } from './llm.ts';

const SYSTEM = `You write a short report on one innings of a cricket match, using only the FACTS given as JSON.
Rules:
- "summary": one or two sentences, at most 220 characters. "highlights": exactly 3 different points, at most 90 characters each.
- Copy every number from FACTS exactly. Never calculate, compare or round. Use players' full names and sentence case.
- Do not predict anything and do not describe shots, the crowd, the pitch or the weather.
Answer with JSON only: {"summary":"<text>","highlights":["<text>","<text>","<text>"]}`;

const answerSchema = z.object({ summary: z.string().max(400), highlights: z.array(z.string().max(160)).length(3) });

// Runs after an innings has ended, next to the ball loop, which does not wait for it.
export async function summariseInnings(matchId: string, cycle: number, innings: InningsNumber): Promise<void> {
  const match = await getMatch(matchId);
  if (!match) return;
  const balls: BallMessage[] = await getCycleBalls(matchId, cycle);
  const facts = buildFacts(balls.filter((ball) => ball.innings <= innings), [match.teamA, match.teamB]);
  const current = facts.innings.at(-1);
  if (!current) return;

  const text = (isFollowed(matchId) && (await writeWithAi(facts))) || null;
  const summary: InningsSummary = {
    cycle,
    innings,
    ...(text ?? templateSummary(current, facts)),
    source: text ? 'ai' : 'template',
  };
  if (await insertSummary(matchId, summary)) publish(matchId, { type: 'innings_summary', summary });
}

async function writeWithAi(facts: MatchFacts) {
  const reply = await complete({
    task: 'summary',
    system: SYSTEM,
    user: `FACTS:\n${JSON.stringify(facts.innings.at(-1))}\nRESULT: ${facts.result ?? 'match still going on'}`,
    schema: answerSchema,
    timeoutMs: 10_000,
  });
  // The same check as for "Ask the match". One wrong line and the whole report is replaced.
  const isTrue = reply && [reply.summary, ...reply.highlights].every((line) => isGrounded(line, facts, null));
  return isTrue ? reply : null;
}

export function templateSummary(innings: InningsFacts, facts: MatchFacts): { summary: string; highlights: string[] } {
  const { battingTeam, score, overs, topScorer, bestBowler, bestOver, runRate } = innings;
  const result = facts.result ? ` ${facts.result}.` : '';
  return {
    summary: `${battingTeam} finished on ${score} in ${overs} overs, at ${runRate} runs an over.${result}`,
    highlights: [
      `Top scorer: ${topScorer?.name} with ${topScorer?.runs} off ${topScorer?.balls} balls`,
      `Best bowler: ${bestBowler?.name} with ${bestBowler?.wickets}/${bestBowler?.runsConceded}`,
      `Biggest over: number ${bestOver?.over}, worth ${bestOver?.runs} runs`,
    ],
  };
}

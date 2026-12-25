import type { MatchFacts } from './facts.ts';
import type { RuleAnswer } from './answerRules.ts';
import { KNOWN_NAMES, numbersIn, playersIn } from './textFacts.ts';

const SPECULATION = /\b(will|likely|probably|expected?|might|should|could|favou?rites?|chance|predict|i think|believe)\b/i;

// Decides whether an AI answer is supported by the fact sheet. If any check fails, the whole
// answer is thrown away. Nothing is repaired.
export function isGrounded(answer: string, facts: MatchFacts, known: RuleAnswer | null): boolean {
  if (answer.trim() === '' || answer.length > 400) return false;
  if (SPECULATION.test(answer)) return false;
  if (namesOutsideTheMatch(answer)) return false;

  // Sentence by sentence, so a number cannot be moved from one player to another.
  const sentences = answer.split(/[.!?;](?:\s|$)/);
  if (!sentences.every((sentence) => numbersAreTrue(sentence, facts))) return false;

  // An answer with no fact in it ("The pitch looks dry") cannot be checked, so it is refused.
  const namesTeam = facts.teams.some((team) => answer.includes(team));
  if (numbersIn(answer).length === 0 && playersIn(answer).length === 0 && !namesTeam) return false;

  // Where code already knows the answer, the AI has to agree with it.
  return known === null || known.mustMention.every((fact) => mentions(answer, fact));
}

function numbersAreTrue(sentence: string, facts: MatchFacts): boolean {
  const allowed = new Set(numbersIn(JSON.stringify(factsAbout(playersIn(sentence), facts))));
  return numbersIn(sentence).every((number) => allowed.has(number));
}

// With no player named, a number may come from anywhere on the sheet. With players named, it
// must come from those players' own lines or from the team totals.
function factsAbout(players: string[], facts: MatchFacts): unknown {
  if (players.length === 0) return facts;
  const isNamed = (line: { name: string }) => players.includes(line.name);
  return facts.innings.map((innings) => ({
    totals: [innings.score, innings.overs, innings.target, innings.runsNeeded, innings.ballsLeft],
    batters: innings.batters.filter(isNamed),
    bowlers: innings.bowlers.filter(isNamed),
    fallOfWickets: innings.fallOfWickets.filter((line) => players.some((player) => line.includes(player))),
  }));
}

// A capitalised word inside a sentence is a name. If it is not a player or team of this match,
// the answer is about something the data does not contain ("Virat Kohli", "Wankhede").
function namesOutsideTheMatch(answer: string): boolean {
  const capitalised = answer.matchAll(/(?<=[\p{L}\d,'’)] )(\p{Lu}\p{Ll}+)/gu);
  return [...capitalised].some(([word]) => !KNOWN_NAMES.has(word));
}

function mentions(answer: string, fact: string): boolean {
  if (/^\d/.test(fact)) return numbersIn(answer).includes(String(Number(fact)));
  return playersIn(answer).includes(fact);
}

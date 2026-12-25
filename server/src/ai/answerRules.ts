import type { InningsFacts, MatchFacts } from './facts.ts';
import { playersIn } from './textFacts.ts';

export interface RuleAnswer {
  answer: string;
  mustMention: string[]; // the facts any correct answer has to contain
}

interface Question {
  text: string; // lower case
  facts: MatchFacts;
  now: InningsFacts; // the innings being played
  team: string | null; // the team the question names, if any
}

interface Rule {
  pattern: RegExp;
  aboutTeam?: boolean; // can also be answered for one named team
  answer: (question: Question) => RuleAnswer | null;
}

const RULES: Rule[] = [
  {
    pattern: /\b(top|highest|leading|best) (run[- ]?)?(scorer|getter|score|batter|batsman)\b|\bmost runs\b/,
    aboutTeam: true,
    answer: ({ facts, team }) => {
      const player = team ? facts.innings.find((i) => i.battingTeam === team)?.topScorer : facts.topScorer;
      if (!player) return null;
      const { name, runs, balls } = player;
      return {
        answer: `${name} is the top scorer for ${player.team} with ${runs} off ${balls} balls.`,
        mustMention: [name, String(runs)],
      };
    },
  },
  {
    pattern: /\b(best|top|leading) (bowler|bowling)\b|\bmost wickets\b/,
    aboutTeam: true,
    answer: ({ facts, team }) => {
      const player = team ? facts.innings.find((i) => i.bowlingTeam === team)?.bestBowler : facts.bestBowler;
      if (!player) return null;
      const { name, wickets, runsConceded, overs } = player;
      return {
        answer: `${name} has the best figures for ${player.team}: ${wickets}/${runsConceded} in ${overs} overs.`,
        mustMention: [name, String(wickets)],
      };
    },
  },
  {
    pattern: /\b(required|asking) (run )?rate\b|\bruns? (are |is )?(needed|required|left)\b|\bneed(s|ed)? to win\b|\btarget\b/,
    answer: ({ now }) =>
      now.target === null
        ? { answer: `There is no target yet: ${now.battingTeam} are batting first.`, mustMention: [] }
        : {
            answer: `${now.battingTeam} need ${now.runsNeeded} runs from ${now.ballsLeft} balls to reach ${now.target}. The required rate is ${now.requiredRunRate}.`,
            mustMention: [],
          },
  },
  {
    pattern: /\brun ?rate\b/,
    answer: ({ now }) => ({
      answer: `The current run rate is ${now.runRate}: ${now.score} in ${now.overs} overs.`,
      mustMention: [String(now.runRate)],
    }),
  },
  {
    pattern: /\bwho('s| is| are)? (currently |now )?(batting|on strike|at the crease|in the middle)\b/,
    answer: ({ now, facts: { battingNow } }) =>
      battingNow && {
        answer: `${battingNow.striker} and ${battingNow.nonStriker} are batting for ${now.battingTeam}.`,
        mustMention: [battingNow.striker],
      },
  },
  {
    pattern: /\bwho('s| is)? (currently |now )?bowling\b/,
    answer: ({ now, facts: { battingNow } }) =>
      battingNow && {
        answer: `${battingNow.bowler} is bowling for ${now.bowlingTeam}.`,
        mustMention: [battingNow.bowler],
      },
  },
  {
    pattern: /\bwhat('s|s| is) the (current |live )?score\b|^(current |live )?score\b/,
    answer: ({ now }) => ({
      answer: `${now.battingTeam} are ${now.score} in ${now.overs} overs.`,
      mustMention: [now.score.split('/')[0]!],
    }),
  },
  {
    pattern: /\bhow many wickets\b/,
    answer: ({ now }) => ({
      answer: `${now.battingTeam} are ${now.score}, so ${now.score.split('/')[1]} wickets have fallen.`,
      mustMention: [now.score.split('/')[1]!],
    }),
  },
  {
    pattern: /\bwho won\b/,
    answer: ({ facts }) =>
      facts.result === null
        ? { answer: 'The match is still being played.', mustMention: [] }
        : { answer: `${facts.result}.`, mustMention: [] },
  },
];

// Questions about the future or about one part of the match are left to the AI. The rules
// know only the match as a whole and the innings being played.
const TOO_SPECIFIC = /\b(will|would|could|should|predict|innings|overs?|last|previous|yesterday|ever|career|ipl|world)\b/;

// Answers the common questions straight from the fact sheet, with no AI involved.
export function answerByRule(question: string, facts: MatchFacts): RuleAnswer | null {
  const now = facts.innings.at(-1);
  if (!now) return null;
  const text = question.toLowerCase().replaceAll('’', "'");
  if (/\b(last|previous) over\b/.test(text)) return lastOver(now);
  if (TOO_SPECIFIC.test(text)) return null;

  const players = playersIn(question);
  if (players.length > 0) return players.length === 1 ? playerFigures(players[0]!, text, facts) : null;

  const team = facts.teams.find((name) => name.toLowerCase().split(' ').some((word) => text.includes(word))) ?? null;
  const rule = RULES.find((r) => r.pattern.test(text));
  if (!rule || (team && !rule.aboutTeam)) return null;
  return rule.answer({ text, facts, now, team });
}

function lastOver(now: InningsFacts): RuleAnswer | null {
  // "12.3" overs: 12 are complete, so the last complete one is number 12.
  const over = now.runsPerOver[Math.floor(Number(now.overs)) - 1];
  if (!over) return null;
  return { answer: `Over ${over.over} went for ${over.runs} runs.`, mustMention: [String(over.runs)] };
}

function playerFigures(name: string, text: string, facts: MatchFacts): RuleAnswer | null {
  const batting = facts.innings.flatMap((i) => i.batters).find((b) => b.name === name);
  const bowling = facts.innings.flatMap((i) => i.bowlers).find((b) => b.name === name);

  if (/\b(wickets?|bowl(ed|ing)?|economy|conceded|figures)\b/.test(text)) {
    if (!bowling) return { answer: `${name} has not bowled in this match so far.`, mustMention: [name] };
    const { wickets, runsConceded, overs, economy } = bowling;
    return {
      answer: `${name} has ${wickets}/${runsConceded} in ${overs} overs, at ${economy} runs an over.`,
      mustMention: [name],
    };
  }
  if (/\b(runs?|score[ds]?|bat(ted|ting)?|balls|fours|sixes|strike rate|doing|made)\b/.test(text)) {
    if (!batting) return { answer: `${name} has not batted in this match so far.`, mustMention: [name] };
    const { runs, balls, fours, sixes, status } = batting;
    return {
      answer: `${name} has ${runs} off ${balls} balls, with ${fours} fours and ${sixes} sixes (${status}).`,
      mustMention: [name],
    };
  }
  return null;
}

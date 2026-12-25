import { config } from '../config.ts';

// Gemini's Decisions API returns the probability that the answer to a question is "yes". That
// suits moderation: no text to parse, and the message cannot talk the model into another task.
// Its free plan allows 10,000 requests a day.
const URL = 'https://generativelanguage.googleapis.com/v1beta/decisions';
const TIMEOUT_MS = 1500;
const BLOCK_FROM = 0.7;

const QUESTION = {
  type: 'noul',
  instructions: 'Is this chat message abusive? It was sent in the live chat of a cricket match, in any language, often Hinglish.',
  criteria: {
    true_description:
      'Insults or harasses a person, hate speech, a slur, a threat, sexual content, or swearing, also when disguised by spelling.',
    false_description:
      'Normal fan talk: excitement, friendly teasing between teams, criticism of a shot, a player or a team without abuse.',
  },
};

// Returns null when the AI could not decide in time. The caller then relies on the blocklist.
export async function abuseProbability(text: string): Promise<number | null> {
  if (!config.geminiKey) return null;
  try {
    const response = await fetch(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.geminiKey },
      body: JSON.stringify({ model: 'gemini-decision-2', input: text, questions: { abusive: QUESTION } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = (await response.json()) as { answers?: { abusive?: { noul?: number } } };
    return body.answers?.abusive?.noul ?? null;
  } catch (err) {
    console.warn(`AI moderation failed: ${String(err).slice(0, 200)}`);
    return null;
  }
}

export async function isAbusive(text: string): Promise<boolean> {
  const probability = await abuseProbability(text);
  return probability !== null && probability >= BLOCK_FROM;
}

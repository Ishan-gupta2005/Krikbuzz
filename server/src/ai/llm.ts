import type { z } from 'zod';
import { config } from '../config.ts';

type Task = 'commentary' | 'ask' | 'summary';

interface Model {
  provider: 'gemini' | 'groq';
  name: string;
  options?: object; // extra request fields for this model
}

// Both providers accept the same OpenAI-style request, so one small client is enough.
const PROVIDERS = {
  gemini: { url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', key: config.geminiKey },
  groq: { url: 'https://api.groq.com/openai/v1/chat/completions', key: config.groqKey },
};

// Free limits are per model, and small: Groq allows 100 requests a day for each. So each task
// starts with a different model, and commentary cannot use up what "Ask the match" needs.
const GEMINI_35: Model = { provider: 'gemini', name: 'gemini-3.5-flash-lite' };
const GEMINI_31: Model = { provider: 'gemini', name: 'gemini-3.1-flash-lite', options: { reasoning_effort: 'minimal' } };
const GROQ_LARGE: Model = { provider: 'groq', name: 'openai/gpt-oss-120b', options: { reasoning_effort: 'low' } };
const GROQ_SMALL: Model = { provider: 'groq', name: 'openai/gpt-oss-20b', options: { reasoning_effort: 'low' } };

const MODELS: Record<Task, Model[]> = {
  commentary: [GEMINI_35, GROQ_SMALL],
  ask: [GROQ_LARGE, GEMINI_31],
  summary: [GEMINI_31, GROQ_LARGE],
};

// A model that answered "too many requests" is left alone until this time.
const pausedUntil = new Map<string, number>();

export function hasLlm(): boolean {
  return Boolean(config.geminiKey || config.groqKey);
}

interface Request<T extends z.ZodType> {
  task: Task;
  system: string;
  user: string;
  schema: T; // the JSON shape the model must answer with
  timeoutMs: number; // for each model that is tried
}

// Tries the models of a task in order. Returns null when none gave a usable answer, so every
// caller must have a plan for working without AI.
export async function complete<T extends z.ZodType>(request: Request<T>): Promise<z.infer<T> | null> {
  for (const model of MODELS[request.task]) {
    if (!PROVIDERS[model.provider].key || Date.now() < (pausedUntil.get(model.name) ?? 0)) continue;
    try {
      const text = await callModel(model, request);
      return request.schema.parse(extractJson(text));
    } catch (err) {
      console.warn(`AI ${request.task} failed on ${model.name}: ${String(err).slice(0, 200)}`);
    }
  }
  return null;
}

async function callModel(model: Model, request: Request<z.ZodType>): Promise<string> {
  const { url, key } = PROVIDERS[model.provider];
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: model.name,
      messages: [
        { role: 'system', content: request.system },
        { role: 'user', content: request.user },
      ],
      ...model.options,
    }),
    signal: AbortSignal.timeout(request.timeoutMs),
  });
  if (response.status === 429) {
    const seconds = Number(response.headers.get('retry-after')) || 60;
    pausedUntil.set(model.name, Date.now() + Math.min(seconds, 3600) * 1000);
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  return body.choices?.[0]?.message?.content ?? '';
}

// Models sometimes wrap JSON in a code fence or add a sentence around it.
export function extractJson(text: string): unknown {
  return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
}

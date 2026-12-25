import type { z } from 'zod';
import { HttpError } from './middleware/error.ts';

// Checks a request body and returns it typed, or answers 400 with the first problem.
export function parseBody<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0]!;
  const field = issue.path.join('.');
  throw new HttpError(400, 'BAD_REQUEST', field ? `${field}: ${issue.message}` : issue.message);
}

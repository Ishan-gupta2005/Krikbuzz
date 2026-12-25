import { isAbusive } from '../ai/moderate.ts';
import { isBlocked } from './blocklist.ts';

// The blocklist answers at once and needs no network. The AI sees what a word list cannot.
// If the AI is down, chat stays open with the blocklist alone: a silent chat during a match
// would be worse than a rude message that an admin can delete.
export async function isAllowed(text: string): Promise<boolean> {
  return !isBlocked(text) && !(await isAbusive(text));
}

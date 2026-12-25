import { isBlocked } from './blocklist.ts';

export async function isAllowed(text: string): Promise<boolean> {
  return !isBlocked(text);
}

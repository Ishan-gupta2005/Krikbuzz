import { hasFans } from './hub.ts';

const STAYS_INTERESTED_MS = 3 * 60_000;
const lastRequest = new Map<string, number>();

export function noteRequest(matchId: string): void {
  lastRequest.set(matchId, Date.now());
}

// Is anybody following this match? AI calls are only spent on matches that somebody follows.
// The uptime pinger does not count, because /api/health does not belong to a match.
export function isFollowed(matchId: string): boolean {
  return hasFans(matchId) || Date.now() - (lastRequest.get(matchId) ?? 0) < STAYS_INTERESTED_MS;
}

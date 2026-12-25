import { onCommand, sendCommand } from './bus.ts';
import { matchesWithFans } from './hub.ts';

// Is anybody following a match? AI calls are only spent on matches that somebody follows.
// The uptime pinger does not count, because /api/health does not belong to a match.
const STAYS_FOLLOWED_MS = 3 * 60_000;
const lastSeen = new Map<string, number>();

export function noteRequest(matchId: string): void {
  lastSeen.set(matchId, Date.now());
}

export function isFollowed(matchId: string): boolean {
  return matchesWithFans().includes(matchId) || Date.now() - (lastSeen.get(matchId) ?? 0) < STAYS_FOLLOWED_MS;
}

// Commentary is written by the instance that plays the match, but the fans may be connected
// to another one. So every instance tells the others once a minute which matches are watched.
export function shareInterest(): void {
  onCommand((command) => {
    if (command.type === 'followed') noteRequest(command.matchId);
  });
  setInterval(() => {
    for (const matchId of matchesWithFans()) sendCommand({ type: 'followed', matchId });
  }, 60_000);
}

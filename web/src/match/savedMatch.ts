import type { MatchState } from './matchState.ts';

// The last known score, kept in the browser so the scorecard also opens without a connection.
export type SavedMatch = Pick<MatchState, 'cycle' | 'lastSeq' | 'scoredSeq' | 'innings' | 'balls' | 'summaries'>;

const BALLS_SAVED = 40;
const keyOf = (matchId: string) => `krikbuzz-match-1-${matchId}`; // raise the 1 when the shape changes

export function saveMatch(matchId: string, state: MatchState): void {
  const { cycle, lastSeq, scoredSeq, innings, balls, summaries } = state;
  const saved: SavedMatch = { cycle, lastSeq, scoredSeq, innings, balls: balls.slice(-BALLS_SAVED), summaries };
  try {
    localStorage.setItem(keyOf(matchId), JSON.stringify(saved));
  } catch {
    // Storage is full or blocked. Then there is just no offline scorecard.
  }
}

export function loadSavedMatch(matchId: string): SavedMatch | null {
  try {
    return JSON.parse(localStorage.getItem(keyOf(matchId)) ?? 'null');
  } catch {
    return null;
  }
}

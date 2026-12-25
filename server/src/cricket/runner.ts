import { config } from '../config.ts';
import { listMatches } from '../db/matches.ts';
import { onCommand } from '../realtime/bus.ts';
import { runningMatches, startLoop, stopLoop } from './engine.ts';

// Only the leading instance plays matches. The others just pass the balls on.
let leading = false;

export function isLeading(): boolean {
  return leading;
}

export function startLeading(): void {
  leading = true;
}

// Continues every live match from its last stored ball, after a restart or a change of leader.
export async function resumeLiveMatches(): Promise<void> {
  for (const match of await listMatches()) {
    if (match.status === 'live') startLoop(match.id, config.simIntervalMs);
  }
}

export function stopLeading(): void {
  leading = false;
  runningMatches().forEach(stopLoop);
}

onCommand((command) => {
  if (!leading) return;
  if (command.type === 'start') startLoop(command.matchId, command.intervalMs);
  if (command.type === 'stop') stopLoop(command.matchId);
});

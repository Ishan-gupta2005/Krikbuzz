import type { BallMessage } from '../../../shared/types.ts';

// Tells screen readers about wickets, boundaries and the end of an over. Reading out every
// ball would never stop talking.
export function Announcer({ balls }: { balls: BallMessage[] }) {
  const worthSaying = balls.findLast((ball) => ball.isWicket || ball.runsBat >= 4 || endsOver(ball));
  return (
    <p aria-live="polite" className="sr-only">
      {worthSaying && describe(worthSaying)}
    </p>
  );
}

function endsOver(ball: BallMessage): boolean {
  return ball.legal && ball.score.legalBalls % 6 === 0;
}

function describe(ball: BallMessage): string {
  const score = `${ball.battingTeam} ${ball.score.runs} for ${ball.score.wickets}`;
  if (ball.wicket) return `Wicket. ${ball.wicket.playerOut}, ${ball.wicket.kind}. ${score}.`;
  if (ball.runsBat >= 4) return `${ball.runsBat === 6 ? 'Six' : 'Four'} by ${ball.batter}. ${score}.`;
  return `End of over ${ball.over + 1}. ${score}.`;
}

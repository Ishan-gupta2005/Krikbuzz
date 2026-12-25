import { toScore } from '../../../shared/reducer.ts';
import type { BatterLine, InningsCard } from '../../../shared/types.ts';
import type { MatchState } from '../match/matchState.ts';
import { BallChip } from './BallChip.tsx';

export function Scoreboard({ state }: { state: MatchState }) {
  const card = state.innings.at(-1);
  const lastBall = state.balls.at(-1);
  if (!card || !lastBall) return <BoardSkeleton />;

  const score = toScore(card);
  const first = state.innings[0]!;
  const thisOver = state.balls.filter(
    (b) => b.cycle === lastBall.cycle && b.innings === lastBall.innings && b.over === lastBall.over,
  );
  const ballsToCome = 6 - thisOver.filter((b) => b.legal).length;
  // In the order they came in, so the names stay in place when the strike changes.
  const atTheCrease = card.batters.filter((b) => b.name === lastBall.batter || b.name === lastBall.nonStriker);
  const bowler = card.bowlers.find((b) => b.name === lastBall.bowler);

  return (
    <section aria-label="Scoreboard" className="border-b border-line px-4 pt-1 pb-3 lg:px-0 lg:pb-5">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="truncate font-board text-xl font-semibold lg:text-2xl">{card.battingTeam}</h2>
          {/* The key restarts the animation when a four, a six or a wicket changes the score. */}
          <p
            key={isBigBall(lastBall) ? lastBall.seq : 'calm'}
            className={`origin-left font-board text-7xl leading-[0.85] font-bold tabular-nums lg:text-8xl ${
              isBigBall(lastBall) ? 'animate-pop' : ''
            }`}
          >
            {score.runs}
            <span className="text-dim">/</span>
            {score.wickets}
          </p>
        </div>
        <dl className="grid shrink-0 grid-cols-[auto_auto] items-baseline gap-x-2 text-right font-board text-xl leading-tight font-semibold tabular-nums">
          <Figure label="Overs" value={score.overs} />
          <Figure label="Run rate" value={score.runRate.toFixed(2)} />
          {score.requiredRunRate !== null && <Figure label="Required" value={score.requiredRunRate.toFixed(2)} lamp />}
        </dl>
      </div>

      <p className="mt-2 text-sm text-dim">{situation(card, first)}</p>

      <div className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 text-sm lg:max-w-xl">
        <ul>
          {atTheCrease.map((batter) => (
            <Batter key={batter.name} batter={batter} onStrike={batter.name === card.striker} />
          ))}
        </ul>
        {bowler && (
          <p className="text-right">
            <span className="block max-w-36 truncate">{bowler.name}</span>
            <span className="text-dim tabular-nums">
              {bowler.wickets}/{bowler.runs} in {bowler.overs}
            </span>
          </p>
        )}
      </div>

      <div className="mt-2 flex items-center gap-1.5 overflow-x-auto">
        <h3 className="sr-only">This over</h3>
        {thisOver.map((ball) => (
          <BallChip key={ball.seq} ball={ball} className="animate-rise" />
        ))}
        {Array.from({ length: ballsToCome }, (_, i) => (
          <span key={i} aria-hidden className="size-8 shrink-0 rounded-full border border-dashed border-line" />
        ))}
      </div>
    </section>
  );
}

function isBigBall(ball: { isWicket: boolean; runsBat: number }): boolean {
  return ball.isWicket || ball.runsBat >= 4;
}

function situation(card: InningsCard, first: InningsCard): string {
  if (card.target === null) return 'First innings';
  const need = card.target - card.runs;
  if (need <= 0) return `${card.battingTeam} won the match`;
  const ballsLeft = 120 - card.legalBalls;
  if (card.wickets === 10 || ballsLeft === 0) {
    return need === 1 ? 'The match is tied' : `${first.battingTeam} won by ${need - 1} runs`;
  }
  return `Need ${need} from ${ballsLeft} balls to reach ${card.target}`;
}

function Figure({ label, value, lamp = false }: { label: string; value: string; lamp?: boolean }) {
  return (
    <>
      <dt className="font-sans text-xs font-normal text-dim">{label}</dt>
      <dd className={lamp ? 'text-lamp' : ''}>{value}</dd>
    </>
  );
}

function Batter({ batter, onStrike }: { batter: BatterLine; onStrike: boolean }) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${onStrike ? 'bg-lamp' : 'bg-line'}`} />
      <span className={`truncate ${batter.out ? 'text-dim line-through' : ''}`}>{batter.name}</span>
      {onStrike && <span className="sr-only">on strike</span>}
      <span className="font-semibold tabular-nums">{batter.runs}</span>
      <span className="text-dim tabular-nums">({batter.balls})</span>
    </li>
  );
}

function BoardSkeleton() {
  return (
    <section aria-label="Scoreboard" className="border-b border-line px-4 py-3 lg:px-0">
      <span role="status" className="sr-only">Loading the score</span>
      <div className="h-6 w-40 animate-pulse rounded bg-turf-light" />
      <div className="mt-2 h-16 w-48 animate-pulse rounded bg-turf-light" />
      <div className="mt-3 h-20 animate-pulse rounded bg-turf-light" />
    </section>
  );
}

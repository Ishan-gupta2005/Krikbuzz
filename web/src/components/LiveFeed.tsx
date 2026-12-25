import { useState } from 'react';
import type { BallMessage } from '../../../shared/types.ts';
import type { MatchState } from '../match/matchState.ts';
import { ballChip } from '../match/overs.ts';
import { BallChip } from './BallChip.tsx';
import { Scorecard } from './Scorecard.tsx';
import { EmptyState, Skeleton } from './States.tsx';

export function LiveFeed({ state }: { state: MatchState }) {
  const [view, setView] = useState<'balls' | 'scorecard'>('balls');
  if (!state.loaded) return <Skeleton rows={7} />;

  return (
    <>
      <div className="flex gap-2 px-4 pt-3 lg:px-0">
        {(['balls', 'scorecard'] as const).map((id) => (
          <button
            key={id}
            aria-pressed={view === id}
            onClick={() => setView(id)}
            className={`min-h-11 rounded-full px-4 text-sm font-semibold ${
              view === id ? 'bg-chalk text-night' : 'bg-turf-light text-chalk'
            }`}
          >
            {id === 'balls' ? 'Ball by ball' : 'Scorecard'}
          </button>
        ))}
      </div>
      {view === 'scorecard' ? <Scorecard innings={state.innings} /> : <Balls balls={state.balls} />}
    </>
  );
}

function Balls({ balls }: { balls: BallMessage[] }) {
  if (balls.length === 0) {
    return <EmptyState title="Players are walking out">The first ball will appear here in a moment.</EmptyState>;
  }
  const newestFirst = balls.toReversed();
  return (
    <ol className="px-4 py-2 lg:px-0">
      {newestFirst.map((ball, index) => {
        const next = newestFirst[index - 1]; // the ball bowled after this one
        const overEnded = next !== undefined && (next.over !== ball.over || next.innings !== ball.innings);
        return (
          <li key={ball.seq}>
            {overEnded && <OverSummary balls={balls} last={ball} />}
            <Ball ball={ball} />
          </li>
        );
      })}
    </ol>
  );
}

function Ball({ ball }: { ball: BallMessage }) {
  return (
    <div className="flex animate-rise items-start gap-3 py-2.5">
      <span className="w-9 shrink-0 pt-1 text-right font-board text-lg font-semibold text-dim tabular-nums">
        {ball.over}.{ball.ball}
      </span>
      <BallChip ball={ball} />
      <div className="min-w-0 pt-0.5">
        <p>{ball.commentary ?? <span className="text-dim first-letter:uppercase">{ballChip(ball).spoken}</span>}</p>
        <p className="text-sm text-dim">
          {ball.bowler} to {ball.batter}
          {ball.commentarySource === 'ai' && <span className="ml-2 text-xs text-lamp">AI commentary</span>}
        </p>
      </div>
    </div>
  );
}

function OverSummary({ balls, last }: { balls: BallMessage[]; last: BallMessage }) {
  const over = balls.filter((b) => b.cycle === last.cycle && b.innings === last.innings && b.over === last.over);
  // The oldest over in the feed may be cut off, and a total of half an over would be wrong.
  const isWhole = over[0]!.ball === 1;
  const runs = over.reduce((sum, b) => sum + b.runs, 0);
  return (
    <p className="my-1 flex justify-between rounded-lg bg-turf-light px-3 py-2 font-board text-lg font-semibold tabular-nums">
      <span>
        End of over {last.over + 1}
        {isWhole && <span className="text-lamp">: {runs} runs</span>}
      </span>
      <span>
        {last.score.runs}/{last.score.wickets}
      </span>
    </p>
  );
}

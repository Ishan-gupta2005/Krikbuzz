import { useCallback, useEffect, useState } from 'react';
import type { Bucket, Prediction } from '../../../shared/types.ts';
import { api, type Session } from '../api.ts';
import type { MatchState } from '../match/matchState.ts';
import { nextOverOf } from '../match/overs.ts';
import { EmptyState, Skeleton } from './States.tsx';

const BUCKETS: { id: Bucket; mood: string }[] = [
  { id: '0-5', mood: 'Tight' },
  { id: '6-10', mood: 'Steady' },
  { id: '11+', mood: 'Big over' },
];

interface Props {
  matchId: string;
  session: Session | null;
  onNeedLogin: () => void;
  state: MatchState;
}

export function Predict({ matchId, session, onNeedLogin, state }: Props) {
  const [mine, setMine] = useState<Prediction[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const token = session?.token;

  const loadMine = useCallback(() => {
    if (!token) return;
    api.myPredictions(matchId, token).then(
      (result) => setMine(result.predictions),
      () => {}, // the list is a bonus here; it is loaded again after every over
    );
  }, [matchId, token]);

  // A new leaderboard means an over was scored, so the points of my predictions changed too.
  useEffect(loadMine, [loadMine, state.leaderboard]);

  const lastBall = state.balls.at(-1);
  if (!lastBall) return <Skeleton rows={3} />;
  const next = nextOverOf(lastBall);
  const chosen = next && mine.find((p) => p.cycle === lastBall.cycle && p.innings === next.innings && p.over === next.over);

  async function predict(bucket: Bucket) {
    if (!token) return onNeedLogin();
    if (!next) return;
    setBusy(true);
    setError('');
    try {
      const { prediction } = await api.predict(matchId, { ...next, bucket }, token);
      setMine((old) => [prediction, ...old]);
    } catch (err) {
      setError((err as Error).message);
      loadMine();
    }
    setBusy(false);
  }

  return (
    <div className="p-4">
      {next ? (
        <section>
          <h2 className="font-board text-3xl leading-none font-bold">
            {next.innings === lastBall.innings ? `Runs in over ${next.over + 1}?` : 'Runs in the first over of the chase?'}
          </h2>
          <p className="mt-1 text-sm text-dim">
            {next.innings === lastBall.innings ? 'Locks when the over starts.' : 'Locks when the second innings starts.'} 10
            points for the right range, 3 for the one next to it.
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {BUCKETS.map(({ id, mood }) => (
              <button
                key={id}
                disabled={busy || Boolean(chosen)}
                aria-pressed={chosen?.bucket === id}
                onClick={() => void predict(id)}
                className={`min-h-24 rounded-xl border-2 ${
                  chosen?.bucket === id
                    ? 'border-lamp bg-lamp text-night'
                    : 'border-line bg-turf-light enabled:hover:border-lamp disabled:opacity-50'
                }`}
              >
                <span className="block font-board text-4xl leading-none font-bold">{id}</span>
                <span className="text-sm">{mood}</span>
              </button>
            ))}
          </div>
          <p role="status" className="mt-3 min-h-6 text-sm">
            {error ? <span className="text-wicket">{error}</span> : chosen && 'You are in. Points arrive when the over ends.'}
          </p>
        </section>
      ) : (
        <EmptyState title="Last over of the match">Predictions open again when the next match starts.</EmptyState>
      )}

      <h2 className="mt-4 font-board text-xl font-semibold">Your predictions</h2>
      {mine.length === 0 ? (
        <p className="mt-1 text-sm text-dim">
          {session ? 'None yet. Pick a range above.' : 'Log in to predict and collect points.'}
        </p>
      ) : (
        <ul className="mt-1">
          {mine.map((p) => (
            <PastPrediction key={p.id} prediction={p} />
          ))}
        </ul>
      )}
    </div>
  );
}

function PastPrediction({ prediction: p }: { prediction: Prediction }) {
  const outcome =
    p.points === null ? 'waiting' : p.actualRuns === null ? 'over not bowled' : `${p.actualRuns} runs came`;
  return (
    <li className="flex items-center justify-between border-t border-line py-2 text-sm">
      <span>
        Over {p.over + 1}, {p.innings === 1 ? '1st' : '2nd'} innings: <strong>{p.bucket}</strong>
        <span className="block text-dim">{outcome}</span>
      </span>
      {p.points !== null && (
        <span className={`font-board text-2xl font-bold tabular-nums ${p.points > 0 ? 'text-lamp' : 'text-dim'}`}>
          +{p.points}
        </span>
      )}
    </li>
  );
}

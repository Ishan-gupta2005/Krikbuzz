import { useCallback, useEffect, useState, type Dispatch } from 'react';
import type { LeaderboardEntry } from '../../../shared/types.ts';
import { api, type Session } from '../api.ts';
import type { Action } from '../match/matchState.ts';
import { EmptyState, ErrorState, Skeleton } from './States.tsx';

interface Props {
  matchId: string;
  session: Session | null;
  top: LeaderboardEntry[] | null;
  dispatch: Dispatch<Action>;
}

export function Leaderboard({ matchId, session, top, dispatch }: Props) {
  const [me, setMe] = useState<LeaderboardEntry | null>(null);
  const [error, setError] = useState('');
  const token = session?.token;

  const load = useCallback(() => {
    api.leaderboard(matchId, token).then(
      (result) => {
        setMe(result.me);
        dispatch({ type: 'leaderboard', top: result.leaderboard });
      },
      (err: Error) => setError(err.message),
    );
  }, [matchId, token, dispatch]);
  useEffect(load, [load]);

  if (!top) return error ? <ErrorState message={error} onRetry={load} /> : <Skeleton />;
  if (top.length === 0) {
    return <EmptyState title="Nobody is on the board">Predict the next over and be the first.</EmptyState>;
  }
  const iAmListed = top.some((entry) => entry.userId === session?.user.id);
  return (
    <div className="p-4">
      <h2 className="font-board text-3xl leading-none font-bold">Best predictors</h2>
      <ol className="mt-3">
        {top.map((entry) => (
          <Row key={entry.userId} entry={entry} isMe={entry.userId === session?.user.id} />
        ))}
        {me && !iAmListed && <Row entry={me} isMe />}
      </ol>
    </div>
  );
}

function Row({ entry, isMe }: { entry: LeaderboardEntry; isMe: boolean }) {
  return (
    <li
      className={`flex items-center gap-3 border-t border-line px-2 py-2.5 ${isMe ? 'rounded-lg bg-lamp text-night' : ''}`}
    >
      <span className="w-8 font-board text-2xl font-bold tabular-nums">{entry.rank}</span>
      <span className="min-w-0 flex-1 truncate">
        {entry.name}
        {isMe && ' (you)'}
      </span>
      <span className="font-board text-2xl font-bold tabular-nums">
        {entry.points}
        <span className="sr-only"> points</span>
      </span>
    </li>
  );
}

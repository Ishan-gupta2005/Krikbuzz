import type { User } from '../../../shared/types.ts';
import type { Status } from '../match/useMatch.ts';

const STATUS_TEXT: Record<Status, string> = {
  connecting: 'Connecting',
  live: 'Live',
  'catching-up': 'Catching up',
  reconnecting: 'Reconnecting',
  offline: 'Offline',
};

interface Props {
  status: Status;
  user: User | null;
  onLogin: () => void;
  onLogout: () => void;
}

export function Header({ status, user, onLogin, onLogout }: Props) {
  const isLive = status === 'live';
  return (
    <header className="flex items-center justify-between gap-3 px-4 pt-2 lg:px-0 lg:pt-5">
      <h1 className="font-board text-xl font-bold lg:text-2xl">Krikbuzz Live</h1>
      <p
        role="status"
        className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
          isLive ? 'border-line text-chalk' : 'border-lamp text-lamp'
        }`}
      >
        <span aria-hidden className={`size-2 rounded-full ${isLive ? 'bg-wicket' : 'animate-pulse bg-lamp'}`} />
        {STATUS_TEXT[status]}
      </p>
      <div className="ml-auto flex items-center gap-2 text-sm">
        {user && <span className="max-w-28 truncate text-dim">{user.name}</span>}
        <button
          onClick={user ? onLogout : onLogin}
          className="min-h-11 rounded-full px-3 font-semibold text-lamp hover:bg-turf-light"
        >
          {user ? 'Log out' : 'Log in'}
        </button>
      </div>
    </header>
  );
}

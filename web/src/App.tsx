import { useState } from 'react';
import { loadSession, saveSession, type Session } from './api.ts';
import { Announcer } from './components/Announcer.tsx';
import { Ask } from './components/Ask.tsx';
import { AuthDialog } from './components/AuthDialog.tsx';
import { Chat } from './components/Chat.tsx';
import { Header } from './components/Header.tsx';
import { Leaderboard } from './components/Leaderboard.tsx';
import { LiveFeed } from './components/LiveFeed.tsx';
import { OfflineBanner } from './components/OfflineBanner.tsx';
import { Predict } from './components/Predict.tsx';
import { Scoreboard } from './components/Scoreboard.tsx';
import { ErrorState } from './components/States.tsx';
import { TabBar, type TabId } from './components/TabBar.tsx';
import { useMatch } from './match/useMatch.ts';
import { useIsWide } from './useIsWide.ts';

const matchId = new URLSearchParams(location.search).get('match') ?? 'demo';

export function App() {
  const { state, dispatch, status, error, retry } = useMatch(matchId);
  const [session, setSession] = useState<Session | null>(loadSession);
  const [askingToLogIn, setAskingToLogIn] = useState(false);
  const [tab, setTab] = useState<TabId>('live');
  // On a wide screen the feed is always visible, and the tabs switch the panel beside it.
  const isWide = useIsWide();
  const panel = isWide && tab === 'live' ? 'predict' : tab;

  function changeSession(next: Session | null) {
    saveSession(next);
    setSession(next);
    setAskingToLogIn(false);
  }

  const shared = { matchId, session, onNeedLogin: () => setAskingToLogIn(true) };

  return (
    <div className="mx-auto flex h-dvh max-w-6xl flex-col lg:px-6">
      <Header
        status={status}
        user={session?.user ?? null}
        onLogin={() => setAskingToLogIn(true)}
        onLogout={() => changeSession(null)}
      />
      {status === 'offline' && state.loaded && <OfflineBanner lastBallAt={state.balls.at(-1)?.ts} />}
      <Scoreboard state={state} />
      <Announcer balls={state.balls} />

      {error && !state.loaded ? (
        <main className="flex-1">
          <ErrorState message={error} onRetry={retry} />
        </main>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row lg:gap-6 lg:pb-6">
          {isWide && (
            <section aria-label="Live feed" className="min-h-0 flex-1 overflow-y-auto">
              <LiveFeed matchId={matchId} state={state} />
            </section>
          )}
          <main className="flex min-h-0 flex-1 flex-col lg:max-w-sm lg:flex-col-reverse lg:rounded-2xl lg:bg-turf">
            <div
              role="tabpanel"
              id="panel"
              aria-labelledby={`tab-${panel}`}
              tabIndex={0}
              className="min-h-0 flex-1 overflow-y-auto"
            >
              {panel === 'live' && <LiveFeed matchId={matchId} state={state} />}
              {panel === 'predict' && <Predict key={session?.user.id} {...shared} state={state} />}
              {panel === 'table' && <Leaderboard {...shared} top={state.leaderboard} dispatch={dispatch} />}
              {panel === 'chat' && <Chat {...shared} messages={state.chat} dispatch={dispatch} />}
              {panel === 'ask' && <Ask {...shared} />}
            </div>
            <TabBar selected={panel} onSelect={setTab} withLive={!isWide} />
          </main>
        </div>
      )}

      {askingToLogIn && <AuthDialog onDone={changeSession} onClose={() => setAskingToLogIn(false)} />}
    </div>
  );
}

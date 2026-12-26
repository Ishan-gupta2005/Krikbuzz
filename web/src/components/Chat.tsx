import { useCallback, useEffect, useRef, useState, type Dispatch, type SubmitEvent } from 'react';
import type { ChatMessage } from '../../../shared/types.ts';
import { api, ApiError, type Session } from '../api.ts';
import type { Action } from '../match/matchState.ts';
import { EmptyState, ErrorState, Skeleton } from './States.tsx';
import { TextBox } from './TextBox.tsx';

interface Props {
  matchId: string;
  session: Session | null;
  onNeedLogin: () => void;
  messages: ChatMessage[] | null;
  dispatch: Dispatch<Action>;
}

export function Chat({ matchId, session, onNeedLogin, messages, dispatch }: Props) {
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [waitSeconds, setWaitSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    api.chat(matchId).then(
      ({ messages }) => dispatch({ type: 'chat_history', messages }),
      (err: Error) => setLoadError(err.message),
    );
  }, [matchId, dispatch]);
  useEffect(load, [load]);

  const newest = messages?.at(-1)?.id;
  // The braces matter: newer browsers return a promise here, and React would take a returned
  // value for a clean-up function.
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [newest]);

  // Counts down after "too many messages".
  useEffect(() => {
    if (waitSeconds === 0) return;
    const timer = setTimeout(() => setWaitSeconds(waitSeconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [waitSeconds]);

  async function send(event: SubmitEvent) {
    event.preventDefault();
    if (!session) return onNeedLogin();
    const box = input.current!;
    if (!box.value.trim()) return;
    setBusy(true);
    setNotice('');
    try {
      const { message } = await api.sendChat(matchId, box.value, session.token);
      dispatch({ type: 'chat', message });
      box.value = '';
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) setWaitSeconds(err.retryAfterSeconds);
      else setNotice((err as Error).message);
    }
    setBusy(false);
  }

  async function remove(id: number) {
    if (!session) return;
    await api.deleteChat(matchId, id, session.token).catch((err: Error) => setNotice(err.message));
  }

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex-1">
        {!messages && (loadError ? <ErrorState message={loadError} onRetry={load} /> : <Skeleton />)}
        {messages?.length === 0 && <EmptyState title="Quiet in the stands">Say something about the match.</EmptyState>}
        <ul className="space-y-3 p-4">
          {messages?.map((message) => (
            <li key={message.id} className={message.userId === session?.user.id ? 'pl-8 text-right' : 'pr-8'}>
              <p className="text-xs text-dim">
                {message.userName}
                {session?.user.role === 'admin' && (
                  <button onClick={() => void remove(message.id)} className="ml-2 min-h-6 px-1 text-wicket underline">
                    Delete
                  </button>
                )}
              </p>
              <p
                className={`mt-0.5 inline-block rounded-2xl px-3 py-2 text-left wrap-anywhere ${
                  message.userId === session?.user.id ? 'bg-lamp text-night' : 'bg-turf-light'
                }`}
              >
                {message.text}
              </p>
            </li>
          ))}
        </ul>
        <div ref={end} />
      </div>

      <form onSubmit={(event) => void send(event)} className="sticky bottom-0 border-t border-line bg-turf p-3">
        <p role="status" className="text-sm text-wicket empty:hidden">
          {waitSeconds > 0 ? `Slow down a little. You can send again in ${waitSeconds} s.` : notice}
        </p>
        <div className="mt-1 flex gap-2">
          <TextBox ref={input} label="Your message" placeholder={session ? 'Say something' : 'Log in to chat'} maxLength={280} />
          <button
            disabled={busy || waitSeconds > 0}
            className="min-h-11 rounded-full bg-lamp px-5 font-semibold text-night disabled:opacity-60"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  );
}

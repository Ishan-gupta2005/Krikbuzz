import { useRef, useState } from 'react';
import { api, type Session } from '../api.ts';
import { canListen, speak, useVoiceQuestion } from '../voice.ts';
import { TextBox } from './TextBox.tsx';

const SUGGESTIONS = ['Who is the top scorer?', 'Who is the best bowler?', "What's the run rate?", 'What happened in the last over?'];

interface Exchange {
  id: number;
  question: string;
  answer: string | null; // null while waiting
  outcome: 'answered' | 'refused' | 'failed';
}

export function Ask({ matchId, session }: { matchId: string; session: Session | null }) {
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const busy = exchanges[0]?.answer === null;
  // A spoken question gets a spoken answer, a typed one does not.
  const voice = useVoiceQuestion((question) => void ask(question, true));

  async function ask(question: string, aloud = false) {
    if (!question.trim() || busy) return;
    const id = Date.now();
    input.current!.value = '';
    setExchanges((old) => [{ id, question, answer: null, outcome: 'answered' }, ...old]);
    let result: Pick<Exchange, 'answer' | 'outcome'>;
    try {
      const { answer, grounded } = await api.ask(matchId, question, session?.token);
      result = { answer, outcome: grounded ? 'answered' : 'refused' };
    } catch (err) {
      result = { answer: (err as Error).message, outcome: 'failed' };
    }
    setExchanges((old) => old.map((e) => (e.id === id ? { ...e, ...result } : e)));
    if (aloud && result.answer) speak(result.answer);
  }

  function listen() {
    input.current!.value = ''; // makes room for the spoken words, shown as the placeholder
    voice.start();
  }

  return (
    <div className="p-4">
      <h2 className="font-board text-3xl leading-none font-bold">Ask the match</h2>
      <p className="mt-1 text-sm text-dim">Every number comes from the stored balls of this match. No data, no answer.</p>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void ask(input.current!.value);
        }}
        className="mt-4 flex gap-2"
      >
        <TextBox
          ref={input}
          label="Your question"
          placeholder={voice.listening ? voice.heard || 'Listening…' : 'Ask about this match'}
          readOnly={voice.listening}
          maxLength={300}
        />
        {canListen && (
          <button
            type="button"
            aria-label={voice.listening ? 'Stop listening' : 'Ask by voice'}
            aria-pressed={voice.listening}
            disabled={busy}
            onClick={voice.listening ? voice.stop : listen}
            className={`grid size-11 shrink-0 place-items-center rounded-full disabled:opacity-60 ${
              voice.listening ? 'animate-pulse bg-wicket text-night' : 'bg-turf-light text-chalk hover:bg-line'
            }`}
          >
            <svg aria-hidden viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2">
              <path d="M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3M6 11a6 6 0 0012 0M12 17v4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
        <button disabled={busy} className="min-h-11 rounded-full bg-lamp px-5 font-semibold text-night disabled:opacity-60">
          Ask
        </button>
      </form>
      <p role="status" className="mt-2 text-sm text-wicket empty:hidden">
        {voice.problem}
      </p>

      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {SUGGESTIONS.map((question) => (
          <button
            key={question}
            disabled={busy}
            onClick={() => void ask(question)}
            className="min-h-11 shrink-0 rounded-full bg-turf-light px-4 text-sm hover:bg-line disabled:opacity-60"
          >
            {question}
          </button>
        ))}
      </div>

      <ul aria-live="polite" className="mt-4 space-y-4">
        {exchanges.map(({ id, question, answer, outcome }) => (
          <li key={id} className="border-t border-line pt-3">
            <p className="text-sm text-dim">{question}</p>
            {answer === null ? (
              <p className="mt-1 h-6 w-2/3 animate-pulse rounded bg-turf-light">
                <span className="sr-only">Looking it up</span>
              </p>
            ) : (
              <p className={`mt-1 text-lg ${outcome === 'answered' ? '' : 'text-dim'}`}>{answer}</p>
            )}
            {outcome === 'refused' && <p className="text-xs text-lamp">Not in the match data</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

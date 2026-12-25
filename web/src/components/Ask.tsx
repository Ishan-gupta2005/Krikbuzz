import { useState } from 'react';
import { api, type Session } from '../api.ts';

const SUGGESTIONS = ['Who is the top scorer?', 'Who is the best bowler?', "What's the run rate?", 'What happened in the last over?'];

interface Exchange {
  id: number;
  question: string;
  answer: string | null; // null while waiting
  outcome: 'answered' | 'refused' | 'failed';
}

export function Ask({ matchId, session }: { matchId: string; session: Session | null }) {
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [text, setText] = useState('');
  const busy = exchanges[0]?.answer === null;

  async function ask(question: string) {
    if (!question.trim() || busy) return;
    const id = Date.now();
    setText('');
    setExchanges((old) => [{ id, question, answer: null, outcome: 'answered' }, ...old]);
    let result: Pick<Exchange, 'answer' | 'outcome'>;
    try {
      const { answer, grounded } = await api.ask(matchId, question, session?.token);
      result = { answer, outcome: grounded ? 'answered' : 'refused' };
    } catch (err) {
      result = { answer: (err as Error).message, outcome: 'failed' };
    }
    setExchanges((old) => old.map((e) => (e.id === id ? { ...e, ...result } : e)));
  }

  return (
    <div className="p-4">
      <h2 className="font-board text-3xl leading-none font-bold">Ask the match</h2>
      <p className="mt-1 text-sm text-dim">Every number comes from the stored balls of this match. No data, no answer.</p>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void ask(text);
        }}
        className="mt-4 flex gap-2"
      >
        <input
          aria-label="Your question"
          placeholder="Ask about this match"
          value={text}
          maxLength={300}
          onChange={(event) => setText(event.target.value)}
          className="min-h-11 min-w-0 flex-1 rounded-full border border-line bg-night px-4 text-base placeholder:text-dim"
        />
        <button disabled={busy} className="min-h-11 rounded-full bg-lamp px-5 font-semibold text-night disabled:opacity-60">
          Ask
        </button>
      </form>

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

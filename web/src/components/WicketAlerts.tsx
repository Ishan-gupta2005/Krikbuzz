import { useEffect, useState } from 'react';
import { api } from '../api.ts';
import { alertsUntil, canAlert, switchOff, switchOn } from '../wicketAlerts.ts';

export function WicketAlerts({ matchId }: { matchId: string }) {
  const [serverKey, setServerKey] = useState<string | null>(null);
  const [until, setUntil] = useState(() => (canAlert ? alertsUntil(matchId) : null));
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // The service worker shows the alerts. It exists only in the built app.
    if (canAlert && import.meta.env.PROD) api.pushKey().then(({ key }) => setServerKey(key), () => {});
  }, []);

  // The server stops at that time, so the button has to change as well.
  useEffect(() => {
    if (!until) return;
    const timer = setTimeout(() => setUntil(null), until.getTime() - Date.now());
    return () => clearTimeout(timer);
  }, [until]);

  if (!serverKey) return null;

  async function toggle(key: string) {
    setBusy(true);
    setProblem('');
    try {
      if (until) {
        await switchOff(matchId);
        setUntil(null);
      } else {
        setUntil(await switchOn(matchId, key));
      }
    } catch (err) {
      setProblem((err as Error).message);
    }
    setBusy(false);
  }

  const time = until?.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return (
    <>
      <button
        aria-label="Wicket alerts"
        aria-pressed={until !== null}
        disabled={busy}
        onClick={() => void toggle(serverKey)}
        className={`ml-auto grid size-11 shrink-0 place-items-center rounded-full disabled:opacity-60 ${
          until ? 'bg-lamp text-night' : 'bg-turf-light text-chalk hover:bg-line'
        }`}
      >
        <svg aria-hidden viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2">
          <path d="M6 10a6 6 0 0112 0c0 5 2 6 2 6H4s2-1 2-6M10 20h4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <p role="status" className="w-full text-sm text-dim empty:hidden">
        {busy && 'One moment...'}
        {!busy && problem && <span className="text-wicket">{problem}</span>}
        {!busy && !problem && until && `You get an alert for every wicket until ${time}.`}
      </p>
    </>
  );
}

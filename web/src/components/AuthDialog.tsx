import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { api, type Session } from '../api.ts';

// The public demo login from the README.
const DEMO = { email: 'fan@krikbuzz.test', password: 'fan-demo-123' };

export function AuthDialog({ onDone, onClose }: { onDone: (session: Session) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [isNew, setIsNew] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // showModal() gives the focus trap, the Escape key and the backdrop for free.
  useEffect(() => dialog.current?.showModal(), []);

  async function run(action: Promise<Session>) {
    setBusy(true);
    setError('');
    try {
      onDone(await action);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '');
    const login = { email: field('email'), password: field('password') };
    void run(isNew ? api.signup({ ...login, name: field('name') }) : api.login(login));
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="auth-title"
      className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-line bg-turf p-5 text-chalk backdrop:bg-night/80"
    >
      <div className="flex items-start justify-between">
        <h2 id="auth-title" className="font-board text-3xl font-bold">
          {isNew ? 'Join the match' : 'Welcome back'}
        </h2>
        <button aria-label="Close" onClick={onClose} className="-mt-2 -mr-2 size-11 text-2xl text-dim hover:text-chalk">
          ×
        </button>
      </div>
      <p className="text-sm text-dim">Predictions and chat need an account. Everything else is open.</p>

      <form onSubmit={submit} className="mt-4 space-y-3">
        {isNew && <Field label="Name" name="name" autoComplete="nickname" maxLength={50} />}
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field
          label={isNew ? 'Password (6 or more characters)' : 'Password'}
          name="password"
          type="password"
          minLength={6}
          autoComplete={isNew ? 'new-password' : 'current-password'}
        />
        {error && <p role="alert" className="text-sm text-wicket">{error}</p>}
        <button disabled={busy} className="min-h-11 w-full rounded-full bg-lamp font-semibold text-night disabled:opacity-60">
          {busy ? 'One moment' : isNew ? 'Create account' : 'Log in'}
        </button>
      </form>

      <button
        disabled={busy}
        onClick={() => void run(api.login(DEMO))}
        className="mt-3 min-h-11 w-full rounded-full border border-line font-semibold hover:bg-turf-light disabled:opacity-60"
      >
        Use the demo account
      </button>
      <button onClick={() => setIsNew(!isNew)} className="mt-2 min-h-11 w-full text-sm text-lamp">
        {isNew ? 'I already have an account' : 'I need an account'}
      </button>
    </dialog>
  );
}

function Field({ label, ...input }: { label: string } & React.ComponentProps<'input'>) {
  return (
    <label className="block text-sm">
      {label}
      <input
        required
        {...input}
        className="mt-1 block min-h-11 w-full rounded-lg border border-line bg-night px-3 text-base text-chalk"
      />
    </label>
  );
}

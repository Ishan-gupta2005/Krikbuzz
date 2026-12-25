import type { ReactNode } from 'react';

// The three states every panel can be in before it has content.

export function Skeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" className="space-y-3 p-4">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-12 animate-pulse rounded-lg bg-turf-light" />
      ))}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="font-board text-2xl font-semibold">{title}</p>
      <p className="mt-1 text-dim">{children}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="px-6 py-12 text-center">
      <p className="font-board text-2xl font-semibold">That did not load</p>
      <p className="mt-1 text-dim">{message}</p>
      <button onClick={onRetry} className="mt-4 min-h-11 rounded-full bg-lamp px-6 font-semibold text-night">
        Try again
      </button>
    </div>
  );
}

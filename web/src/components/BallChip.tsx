import type { BallMessage } from '../../../shared/types.ts';
import { ballChip, type Tone } from '../match/overs.ts';

const TONES: Record<Tone, string> = {
  dot: 'bg-turf-light text-dim',
  runs: 'bg-turf-light text-chalk',
  four: 'bg-four text-night',
  six: 'bg-lamp text-night',
  wicket: 'bg-wicket text-night',
  extra: 'border border-dim text-chalk',
};

export function BallChip({ ball, className = '' }: { ball: BallMessage; className?: string }) {
  const { label, tone, spoken } = ballChip(ball);
  return (
    <span
      className={`grid size-8 shrink-0 place-items-center rounded-full font-board text-lg leading-none font-bold ${
        label.length > 2 ? 'text-sm' : ''
      } ${TONES[tone]} ${className}`}
    >
      <span aria-hidden className={tone === 'dot' ? 'size-1.5 rounded-full bg-current' : ''}>
        {label}
      </span>
      <span className="sr-only">{spoken}</span>
    </span>
  );
}

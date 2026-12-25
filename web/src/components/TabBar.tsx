import type { KeyboardEvent } from 'react';

export type TabId = 'live' | 'predict' | 'table' | 'chat' | 'ask';

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'live', label: 'Live', icon: 'M12 8a4 4 0 100 8 4 4 0 000-8M5 5a10 10 0 000 14M19 5a10 10 0 010 14' },
  { id: 'predict', label: 'Predict', icon: 'M12 3a9 9 0 100 18 9 9 0 000-18M12 8a4 4 0 100 8 4 4 0 000-8M12 12h.01' },
  { id: 'table', label: 'Leaders', icon: 'M4 20v-8h5v8M9 20V5h6v15M15 20v-11h5v11M2 20h20' },
  { id: 'chat', label: 'Chat', icon: 'M4 5h16v11H9l-5 4z' },
  { id: 'ask', label: 'Ask', icon: 'M9 9a3 3 0 115 2.2c-1 .8-2 1.3-2 2.8M12 17.5h.01M12 3a9 9 0 100 18 9 9 0 000-18' },
];

interface Props {
  selected: TabId;
  onSelect: (id: TabId) => void;
  withLive: boolean;
}

export function TabBar({ selected, onSelect, withLive }: Props) {
  const tabs = TABS.filter((tab) => withLive || tab.id !== 'live');

  // Arrow keys move between tabs, as screen reader users expect from a tab list.
  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const index = tabs.findIndex((tab) => tab.id === selected);
    const next = tabs[(index + step + tabs.length) % tabs.length]!;
    onSelect(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label="Match sections"
      onKeyDown={onKeyDown}
      className="flex border-t border-line bg-turf pb-[env(safe-area-inset-bottom)] lg:rounded-t-2xl lg:border-t-0 lg:border-b"
    >
      {tabs.map(({ id, label, icon }) => (
        <button
          key={id}
          id={`tab-${id}`}
          role="tab"
          aria-selected={id === selected}
          aria-controls="panel"
          tabIndex={id === selected ? 0 : -1}
          onClick={() => onSelect(id)}
          className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
            id === selected ? 'text-lamp' : 'text-dim hover:text-chalk'
          }`}
        >
          <svg aria-hidden viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2">
            <path d={icon} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {label}
        </button>
      ))}
    </div>
  );
}

import { useSyncExternalStore } from 'react';

const query = window.matchMedia('(min-width: 1024px)');

export function useIsWide(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    () => query.matches,
  );
}

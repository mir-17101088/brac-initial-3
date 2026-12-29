import { useSyncExternalStore } from 'react';

const QUERY = '(min-width: 1024px)';
const media = () =>
  typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY) : null;

/** The page sits beside the map instead of over it. */
export function useWide(): boolean {
  return useSyncExternalStore(
    (f) => {
      window.addEventListener('resize', f);
      return () => window.removeEventListener('resize', f);
    },
    () => !!media()?.matches,
  );
}

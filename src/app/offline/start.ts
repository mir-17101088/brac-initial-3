// The part of "without a line" that is loaded with the app itself, so it stays small. The rest
// (register.ts) comes once everything on the page has arrived and the phone is idle.
import type { Query, QueryClient } from '@tanstack/react-query';
import type { FromWorker } from '../../lib/offline/stores.ts';

/** In a demo build the API answers inside the page, so the worker sees only this one. */
const SHARED = new Set(
  import.meta.env.VITE_API_MODE === 'mock'
    ? ['place']
    : ['atlas', 'points', 'admin-areas', 'guide', 'shape', 'point', 'place'],
);
/** What the worker may store (src/sw/where.ts), as far as it has been asked for. */
export const isShared = (q: Query): boolean =>
  SHARED.has(String(q.queryKey[0])) && q.state.status === 'success';

export function startOffline(client: QueryClient): void {
  if (!import.meta.env.PROD || import.meta.env.VITE_OFFLINE === '0') return;
  if (!('serviceWorker' in navigator)) return;

  // What came from the phone is asked for again as soon as the line has something newer.
  let old = !navigator.onLine;
  const again = () => {
    if (old) void client.invalidateQueries({ predicate: isShared });
    old = false;
  };
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent<FromWorker>) => {
    old = true;
    if (e.data.type === 'newer') again();
  });
  window.addEventListener('online', again);

  const load = () =>
    void import('./register.ts').then(
      (m) => m.register(client, import.meta.url),
      () => undefined, // a newer build has just replaced the files: the next visit finds it
    );
  const look = () => {
    if (document.readyState !== 'complete' || client.isFetching()) setTimeout(look, 1000);
    else if ('requestIdleCallback' in window) window.requestIdleCallback(load);
    else load();
  };
  setTimeout(look, 4000);
}

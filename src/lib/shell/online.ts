// The connection state for the OfflineBanner and for features that queue work (contribute's
// outbox): navigator.onLine plus the online/offline events. onLine can say "online" on a
// captive portal; the ApiClient's own failures are the real signal for requests.
import { useSyncExternalStore } from 'react';

function subscribe(fn: () => void): () => void {
  window.addEventListener('online', fn);
  window.addEventListener('offline', fn);
  return () => {
    window.removeEventListener('online', fn);
    window.removeEventListener('offline', fn);
  };
}

export function isOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, isOnline, () => true);
}

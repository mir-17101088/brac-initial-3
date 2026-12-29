import { CONTENT, PHOTOS, type ToWorker } from './stores.ts';

/** Signing out: what was read on this phone goes with the person. The app's own files stay. */
export async function forgetSeen(): Promise<void> {
  if (typeof caches === 'undefined') return;
  const message: ToWorker = { type: 'forget' };
  navigator.serviceWorker?.controller?.postMessage(message);
  await Promise.all([CONTENT, PHOTOS].map((name) => caches.delete(name)));
}

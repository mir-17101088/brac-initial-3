declare const self: ServiceWorkerGlobalScope;

/**
 * The switch for the day the worker misbehaves (VITE_OFFLINE=0). A phone looks for a new sw.js when
 * the app is opened, finds this one, and is rid of the worker, of all it stored, and of the page
 * that came from it.
 */
export function leave(): void {
  self.addEventListener('install', () => void self.skipWaiting());
  self.addEventListener('activate', (e) => {
    e.waitUntil(
      (async () => {
        for (const name of await caches.keys())
          if (name.startsWith('bd-')) await caches.delete(name);
        await self.registration.unregister();
        // Not awaited: the pages load only once this has ended.
        for (const page of await self.clients.matchAll({ type: 'window' }))
          page.navigate(page.url).catch(() => undefined);
      })(),
    );
  });
}

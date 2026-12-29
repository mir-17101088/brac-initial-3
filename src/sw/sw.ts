// The service worker, built to /sw.js (scripts/offline.ts). It opens the app, and what was seen
// before, on a bad line or without one. How and why: docs/ARCHITECTURE.md, "Without a line".
import { leave } from './leave.ts';
import { work, type Listed } from './work.ts';

declare const self: ServiceWorkerGlobalScope & {
  /** The build writes the list of its files here. */
  readonly __WB_MANIFEST: readonly Listed[];
};

if (import.meta.env.VITE_OFFLINE === '0') leave();
else work(self.__WB_MANIFEST);

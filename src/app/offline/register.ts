// Puts the service worker (src/sw) on the phone, tells it what this visit has loaded, and looks for
// a new version of the app: at the start and when the app comes back to the front, at most once an
// hour. A new version is offered; whoever ignores it gets it at the next fresh start.
import type { QueryClient } from '@tanstack/react-query';
import { isDue } from '../../lib/offline/rules.ts';
import type { ToWorker } from '../../lib/offline/stores.ts';
import { savesData } from '../../lib/prefs/lite.ts';
import { offer } from './NewVersion.tsx';
import { isShared } from './start.ts';

const LOOKED = 'bd.version.looked';
function lastLook(): number | null {
  try {
    return Number(localStorage.getItem(LOOKED)) || null;
  } catch {
    return null;
  }
}
function noteLook(at: number): void {
  try {
    localStorage.setItem(LOOKED, String(at));
  } catch {
    // Not remembered: the next start looks again.
  }
}

const say = (to: ServiceWorker | null, message: ToWorker) => to?.postMessage(message);

/** Is this page from the same build as `worker`? No answer counts as no. */
function isSameBuild(worker: ServiceWorker, entry: string): Promise<boolean> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (e) => resolve(e.data === true);
    setTimeout(() => resolve(false), 5000);
    worker.postMessage({ type: 'same', entry } satisfies ToWorker, [port2]);
  });
}

export async function register(client: QueryClient, entry: string): Promise<void> {
  const sw = navigator.serviceWorker;
  const reg = await sw.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' });

  /** The person has asked for the new version and the page is about to go. */
  let leaving = false;
  const change = () => {
    leaving = true;
    const reload = () => window.location.reload();
    if (!reg.waiting) return reload(); // another tab was quicker
    sw.addEventListener('controllerchange', reload, { once: true });
    say(reg.waiting, { type: 'take-over' });
    setTimeout(reload, 4000); // the button always does something
  };
  const found = async (worker: ServiceWorker) => {
    // The page came from the network and is the new version itself: nothing to ask anybody.
    if (await isSameBuild(worker, entry)) say(worker, { type: 'take-over' });
    else offer(change);
  };
  const follow = (worker: ServiceWorker | null) =>
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && reg.active) void found(worker);
    });
  if (reg.waiting) void found(reg.waiting);
  follow(reg.installing);
  reg.addEventListener('updatefound', () => follow(reg.installing));

  const look = () => {
    const now = Date.now();
    if (document.visibilityState !== 'visible' || !isDue(lastLook(), now)) return;
    // Without a line this fails, and then nobody has looked.
    reg.update().then(
      () => noteLook(now),
      () => undefined,
    );
  };
  look();
  document.addEventListener('visibilitychange', look);

  /** The first visit: its questions were answered before there was a worker to store them. */
  let first = !sw.controller;
  const brief = () => {
    if (leaving) return;
    const urls = new Set(performance.getEntriesByType('resource').map((r) => r.name));
    say(sw.controller, { type: 'seen', urls: Array.from(urls) });
    // Goes through the worker now; the browser asks the server only whether anything has changed.
    if (first) void client.refetchQueries({ predicate: isShared });
    first = false;
    if (!savesData()) say(sw.controller, { type: 'rest' });
  };
  sw.addEventListener('controllerchange', brief);
  if (sw.controller) brief();
}

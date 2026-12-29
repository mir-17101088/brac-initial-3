// What the worker does. One build, one store: this file carries the list of its build's files, and
// the store named after that list never holds another build's.
import { APP, CONTENT, PHOTOS, type FromWorker, type ToWorker } from '../lib/offline/stores.ts';
import { fingerprint, isFile, isSample, isStorable, stem } from './files.ts';
import { isBasic, kindOf, type Here } from './where.ts';

declare const self: ServiceWorkerGlobalScope;

/** One file of the build. `revision` is a checksum where the name has none. */
export interface Listed {
  url: string;
  revision: string | null;
}

const DAY = 86_400_000;
/** Where something is stored, a line that has brought nothing by then counts as none. */
const PATIENCE = 3000;
/** For so long after that, what is stored opens at once: a page asks several things in a row. */
const SLOW = 30_000;
/** A file the phone hasn't got: the server must at least have begun to answer. */
const GIVE_UP = 15_000;
/** Seen content and photos go when they are this old, or when there are too many. */
const OLDEST = 30 * DAY;
const MOST: Readonly<Record<string, number>> = { [CONTENT]: 250, [PHOTOS]: 60 };

const STORED = 'X-Stored';
const SUM = 'X-Checksum';
const LATE = new Error('The line is slow');

function within<T>(ms: number, answer: Promise<T>): Promise<T> {
  return new Promise((ok, no) => {
    const timer = setTimeout(() => no(LATE), ms);
    void answer.then(ok, no).then(() => clearTimeout(timer));
  });
}

/** With its body: a transfer that stops halfway is no answer either. */
const whole = async (res: Response): Promise<Response> =>
  res.ok && res.status !== 204 ? new Response(await res.blob(), res) : res;

/** What index.html loads by itself: scripts, styles, the font. */
const named = (html: string): string[] =>
  Array.from(html.matchAll(/(?:src|href)="([^":]+\.(?:js|css|woff2))"/g), (m) => m[1]!);

const age = (res: Response): number => Date.now() - Number(res.headers.get(STORED) ?? 0);

export function work(list: readonly Listed[]): void {
  const home = new URL(import.meta.env.BASE_URL, self.location.origin);
  const api = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
  const files = new Map(list.map((f) => [home.pathname + f.url, f.revision]));
  const here: Here = { home, api: new URL(api, self.location.origin), files };
  const index = `${home.pathname}index.html`;
  const mine = APP + fingerprint(JSON.stringify(list));

  /** Goes up when somebody signs out; an answer asked for before that is not stored any more. */
  let term = 0;
  let slowUntil = 0;
  /** Storing happens in the background, one thing after the other. */
  let queue = Promise.resolve();
  const later = (job: () => Promise<void>) => (queue = queue.then(job).catch(() => undefined));

  // ---- Files of this build ----

  /** Stores one file, unless it is there: from an older store or the browser's cache if possible. */
  async function keep(path: string): Promise<void> {
    const store = await caches.open(mine);
    if (await store.match(path, { ignoreVary: true })) return;
    const sum = files.get(path) ?? '';
    const old = await caches.match(path, { ignoreVary: true });
    if (old && (old.headers.get(SUM) ?? '') === sum) return store.put(path, old);
    // A name with a hash says what is in the file. For the others the browser compares the checksum.
    for (const cache of [sum ? 'force-cache' : 'default', 'reload'] as const) {
      const res = await fetch(path, { cache, integrity: sum }).catch(() => null);
      if (!res || !isFile(res, path)) continue;
      if (!sum) return store.put(path, res);
      const headers = new Headers(res.headers);
      headers.set(SUM, sum);
      return store.put(path, new Response(await res.blob(), { headers }));
    }
    throw new Error(`${path} did not come`);
  }

  async function install(): Promise<void> {
    const page = await fetch(home.href, { cache: 'no-cache' });
    const text = await page.text();
    const needed = named(text);
    // A newer build reached the server just now. The browser tries again with its worker.
    if (!page.ok || !needed.length || !needed.every((path) => files.has(path)))
      throw new Error('index.html is of another build');
    // What has been used on this phone comes along in its new version.
    const used = new Set<string>();
    for (const name of (await caches.keys()).filter((n) => n.startsWith(APP)))
      for (const { url } of await (await caches.open(name)).keys())
        used.add(stem(new URL(url).pathname));
    const wanted = [...files.keys()].filter(
      (path) => path !== index && (needed.includes(path) || used.has(stem(path))),
    );
    for (const path of wanted) await keep(path);
    // A second look: another worker, taking over at this moment, may have cleared the store.
    for (const path of wanted) await keep(path);
    // Last, so that a store with a page in it is complete.
    await (await caches.open(mine)).put(index, new Response(text, { headers: page.headers }));
  }

  /** Stores of other builds go, unless a newer worker is just filling its own. */
  async function tidy(): Promise<void> {
    for (const name of await caches.keys()) {
      if (self.registration.installing || self.registration.waiting) return;
      if (name.startsWith('bd-') && ![mine, CONTENT, PHOTOS].includes(name))
        await caches.delete(name);
    }
  }

  async function activate(): Promise<void> {
    await tidy();
    // The browser asks for the page while this worker is still waking up.
    await self.registration.navigationPreload?.enable();
    await self.clients.claim();
  }

  // ---- What was seen ----

  async function find(name: string, url: string): Promise<Response | undefined> {
    const res = await (await caches.open(name)).match(url);
    return res && age(res) < OLDEST ? res : undefined;
  }

  /** Under its address alone: the request itself would leave the person's token on the phone. */
  async function save(name: string, url: string, res: Response, since: number): Promise<void> {
    const headers = new Headers(res.headers);
    headers.set(STORED, String(Date.now()));
    headers.delete('Vary');
    const copy = new Response(await res.blob(), { headers });
    if (since !== term) return;
    const store = await caches.open(name);
    await store.put(url, copy);
    const spare = (await store.keys()).filter((r) => !isBasic(r.url)); // oldest first
    for (const r of spare.slice(0, Math.max(0, spare.length - MOST[name]!))) await store.delete(r);
  }

  /** Asks the network, and stores the answer if it may be stored. */
  function ask(e: FetchEvent, name: string, complete: boolean): Promise<Response> {
    const since = term;
    let saved: Promise<void> | undefined;
    const answer = fetch(e.request).then(async (raw) => {
      const res = complete ? await whole(raw) : raw;
      if (isStorable(raw, name)) saved = save(name, e.request.url, res.clone(), since);
      return res;
    });
    e.waitUntil(answer.then(() => saved).catch(() => undefined));
    return answer;
  }

  async function sweep(): Promise<void> {
    await tidy();
    for (const name of [CONTENT, PHOTOS]) {
      const store = await caches.open(name);
      for (const r of await store.keys()) {
        const res = await store.match(r);
        if (res && age(res) < OLDEST) break; // the rest is younger
        await store.delete(r);
      }
    }
  }

  // ---- Answers ----

  /** The network's page, so that nobody is kept on an old version; the stored one without a line. */
  async function open(e: FetchEvent): Promise<Response> {
    const page = (async () =>
      whole(((await e.preloadResponse) as Response | undefined) ?? (await fetch(e.request))))();
    // The page of a new version counts once its files are here too. Otherwise a bad line would show
    // an empty page after every new version, with a complete one lying on the phone.
    const answer = page.then(async (res) => {
      const others = res.ok ? named(await res.clone().text()).filter((f) => !files.has(f)) : [];
      await Promise.all(others.map(async (f) => (await fetch(f)).blob()));
      return res;
    });
    e.waitUntil(answer.catch(() => undefined));
    /** Marked, so that the page doesn't wait for the same line once more (SessionLayout.tsx). */
    const stored = async () => {
      const res = await (await caches.open(mine)).match(index);
      return res && new Response((await res.text()).replace('<html', '<html data-stored'), res);
    };
    try {
      const res = await within(PATIENCE, answer);
      return res.status < 500 ? res : ((await stored()) ?? res);
    } catch (error) {
      if (error === LATE) slowUntil = Date.now() + SLOW;
      return (await stored()) ?? page;
    }
  }

  async function file(e: FetchEvent, path: string): Promise<Response> {
    const store = await caches.open(mine);
    const stored = await store.match(path, { ignoreVary: true });
    if (stored) return stored;
    const res = await within(GIVE_UP, fetch(e.request));
    if (isFile(res, path)) e.waitUntil(later(() => keep(path)));
    return res;
  }

  async function content(e: FetchEvent): Promise<Response> {
    const began = Date.now();
    const answer = ask(e, CONTENT, true);
    const stored = await find(CONTENT, e.request.url);
    if (!stored) return answer;
    const tell = async (message: FromWorker) =>
      (await self.clients.get(e.clientId))?.postMessage(message);
    const wait = began < slowUntil ? 0 : PATIENCE;
    try {
      const res = await within(wait, answer);
      if (res.status < 500) return res;
    } catch (error) {
      if (error === LATE) {
        if (wait) slowUntil = Date.now() + SLOW;
        e.waitUntil(
          answer
            .then((res) => {
              if (Date.now() - began < PATIENCE) slowUntil = 0;
              const [was, is] = [stored, res].map((r) => r.headers.get('ETag'));
              return res.ok && was && is && was !== is ? tell({ type: 'newer' }) : undefined;
            })
            .catch(() => undefined),
        );
      }
    }
    e.waitUntil(tell({ type: 'stored' }));
    return stored;
  }

  /** At once from the phone; asked for again when the copy is a day old. */
  async function photo(e: FetchEvent): Promise<Response> {
    const stored = await find(PHOTOS, e.request.url);
    if (stored && age(stored) < DAY) return stored;
    const answer = ask(e, PHOTOS, false);
    return stored ?? answer;
  }

  // ---- Events ----

  self.addEventListener('install', (e) => e.waitUntil(install()));
  self.addEventListener('activate', (e) => e.waitUntil(activate()));
  self.addEventListener('fetch', (e) => {
    const { method, mode } = e.request;
    const url = new URL(e.request.url);
    const kind = kindOf({ method, url, navigate: mode === 'navigate' }, here);
    if (kind === 'page') e.respondWith(open(e));
    else if (kind === 'file') e.respondWith(file(e, url.pathname));
    else if (kind === 'content') e.respondWith(content(e));
    else if (kind === 'photo') e.respondWith(photo(e));
  });

  /** What the visit loaded before this worker was in charge. Nothing is downloaded a second time. */
  async function takeSeen(urls: readonly string[]): Promise<void> {
    for (const url of urls.map((u) => new URL(u))) {
      const kind = kindOf({ method: 'GET', url, navigate: false }, here);
      if (kind === 'file') await keep(url.pathname).catch(() => undefined);
      if (kind !== 'photo' || (await find(PHOTOS, url.href))) continue;
      const res = await fetch(url.href, { cache: 'only-if-cached', mode: 'same-origin' }).catch(
        () => null,
      );
      if (res && isStorable(res, PHOTOS)) await save(PHOTOS, url.href, res, term);
    }
    await sweep();
  }

  /** Stops at the first file that doesn't come: the line is bad, and the next visit goes on. */
  async function takeRest(): Promise<void> {
    for (const path of files.keys()) if (path !== index && !isSample(path)) await keep(path);
  }

  self.addEventListener('message', (e) => {
    const message = e.data as ToWorker;
    switch (message.type) {
      case 'take-over':
        return e.waitUntil(self.skipWaiting());
      case 'same':
        return e.ports[0]?.postMessage(files.has(new URL(message.entry).pathname));
      case 'seen':
        return e.waitUntil(later(() => takeSeen(message.urls)));
      case 'rest':
        return e.waitUntil(later(takeRest));
      case 'forget':
        term++;
        return e.waitUntil(Promise.all([caches.delete(CONTENT), caches.delete(PHOTOS)]));
    }
  });
}

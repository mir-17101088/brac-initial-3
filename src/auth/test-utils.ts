// Test helpers for src/auth (not imported by app code).
import type { BrowserDeps } from './adapters/browser.ts';
import type { AuthProvider, Session } from './types.ts';

export interface FakeBrowser extends BrowserDeps {
  url: URL;
  assigned: string[];
  posted: { action: string; fields: Readonly<Record<string, string>> }[];
  cookies: string;
  time: number;
  timers: { at: number; cb: () => void; cancelled: boolean }[];
  /** Advance the clock and run due timers. */
  tick(ms: number): void;
  go(path: string): void;
}

export function fakeBrowser(path = '/', origin = 'https://app.test'): FakeBrowser {
  const b: FakeBrowser = {
    url: new URL(path, origin),
    assigned: [],
    posted: [],
    cookies: '',
    time: 1_000_000,
    timers: [],
    location: () => ({
      pathname: b.url.pathname,
      search: b.url.search,
      href: b.url.href,
      origin: b.url.origin,
    }),
    assign: (url) => b.assigned.push(url),
    now: () => b.time,
    setTimer(cb, ms) {
      const t = { at: b.time + ms, cb, cancelled: false };
      b.timers.push(t);
      return () => {
        t.cancelled = true;
      };
    },
    cookie: () => b.cookies,
    postForm: (action, fields) => b.posted.push({ action, fields }),
    tick(ms) {
      b.time += ms;
      for (const t of b.timers.filter((x) => !x.cancelled && x.at <= b.time)) {
        t.cancelled = true;
        t.cb();
      }
    },
    go(p) {
      b.url = new URL(p, origin);
    },
  };
  return b;
}

/** A scriptable AuthProvider for session-controller tests. */
export function fakeProvider(over: Partial<AuthProvider> = {}) {
  let expiredCb: (() => void) | null = null;
  const session: Session = { sub: 'user-1', expiresAt: 5_000 };
  const p = {
    kind: 'oidc' as const,
    credentials: 'same-origin' as const,
    init: () => Promise.resolve<Session | null>(session),
    login: () => Promise.resolve(),
    logout: () => Promise.resolve(),
    getAccessToken: () => Promise.resolve<string | null>('tok'),
    renew: () => Promise.resolve<Session | null>({ sub: 'user-1', expiresAt: 9_000 }),
    onSessionExpired(cb: () => void) {
      expiredCb = cb;
      return () => {
        expiredCb = null;
      };
    },
    clearLocal: () => Promise.resolve(),
    ...over,
    fireExpired: () => expiredCb?.(),
  };
  return p;
}

export const flush = () => new Promise<void>((r) => setTimeout(r, 0));

/** A BroadcastChannel stand-in. `peer()` gives a second end ("another tab") on the same bus. */
export interface FakeChannel {
  onmessage: ((ev: MessageEvent) => void) | null;
  postMessage(data: unknown): void;
  close(): void;
  sent: unknown[];
  closed: boolean;
  peer(): FakeChannel;
}

export function fakeChannel(bus: FakeChannel[] = []): FakeChannel {
  const ch: FakeChannel = {
    onmessage: null,
    sent: [],
    closed: false,
    postMessage(data) {
      if (ch.closed) throw new Error('InvalidStateError: channel closed');
      ch.sent.push(data);
      // Like BroadcastChannel: every other end gets it, the sender does not.
      for (const other of bus) {
        if (other !== ch && !other.closed) other.onmessage?.({ data } as MessageEvent);
      }
    },
    close() {
      ch.closed = true;
    },
    peer: () => fakeChannel(bus),
  };
  bus.push(ch);
  return ch;
}

/** An in-memory Storage, for node-environment tests and for a storage that throws. */
export function memoryStorage(opts: { throws?: boolean } = {}): Storage {
  const m = new Map<string, string>();
  const guard = () => {
    if (opts.throws) throw new Error('SecurityError: storage blocked');
  };
  return {
    get length() {
      return m.size;
    },
    clear() {
      guard();
      m.clear();
    },
    getItem(k) {
      guard();
      return m.has(k) ? (m.get(k) ?? null) : null;
    },
    key(i) {
      guard();
      return [...m.keys()][i] ?? null;
    },
    removeItem(k) {
      guard();
      m.delete(k);
    },
    setItem(k, v) {
      guard();
      m.set(k, String(v));
    },
  };
}

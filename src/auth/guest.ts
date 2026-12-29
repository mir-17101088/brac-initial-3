// Who somebody without an account is for the app (VITE_GUEST=1): may read and play, owns nothing.
import type { ApiClient } from '../api/client.ts';
import { ApiError } from '../api/errors.ts';
import type { Me } from '../api/types.ts';
import { dropHeld, keepHeld, readHeld, toHeld, type Held, type HeldRequest } from './held.ts';
import type { AuthSession } from './session.ts';

export const GUEST_ME: Me = {
  user: {
    id: 'guest',
    name: 'অতিথি',
    pin: '0',
    designation: null,
    programme: null,
    email: null,
    posting_district_id: null,
  },
  capabilities: ['content.read'],
  prefs: {
    lang: 'bn',
    theme: 'system',
    data_saver: false,
    footprint_visibility: 'private',
    email_notifications: false,
  },
};

/** What the person was doing when an account became necessary; the sheet words it. */
export type Why = 'visit' | 'send' | 'points' | 'expired';

export interface Gate {
  /**
   * Opens the sign-in sheet. True once somebody is signed in, false when it was closed. `request` is
   * what the person wants, kept in this tab in case signing in loads the page again (held.ts); null
   * when it has files.
   */
  ask(why: Why, request?: HeldRequest | null): Promise<boolean>;
  /** The sheet's answer. The page goes on by itself or not at all, so nothing is kept. */
  answer(ok: boolean): void;
  /** Off to another page for an account: the question closes, what was wanted stays. */
  leave(): void;
  /** What still waits once somebody is signed in. Given out once; it stays kept until drop(). */
  take(): Held | null;
  /** It has arrived, or nobody wants it any more. */
  drop(): void;
  readonly open: () => Why | null;
  readonly subscribe: (cb: () => void) => () => void;
}

export function createGate(): Gate {
  let why: Why | null = null;
  let waiting: ((ok: boolean) => void)[] = [];
  let taken = false;
  const subs = new Set<() => void>();
  const tell = () => subs.forEach((cb) => cb());
  const close = (ok: boolean) => {
    const all = waiting;
    waiting = [];
    why = null;
    tell();
    all.forEach((resolve) => resolve(ok));
  };
  return {
    ask(next, request) {
      why = next;
      taken = false;
      if (request === undefined) dropHeld();
      else keepHeld(request);
      tell();
      return new Promise((resolve) => waiting.push(resolve));
    },
    answer(ok) {
      if (!why) return;
      dropHeld();
      close(ok);
    },
    leave() {
      if (why) close(false);
    },
    take() {
      // While the sheet is open its own page still waits, and sends it.
      const held = why || taken ? null : readHeld();
      if (held) taken = true;
      return held;
    },
    drop: dropHeld,
    open: () => why,
    subscribe(cb) {
      subs.add(cb);
      return () => subs.delete(cb);
    },
  };
}

/** Reads about "me" that a guest gets without a request. A new `/me/...` read needs a line here. */
const ANSWERS: Readonly<Record<string, unknown>> = {
  '/me': GUEST_ME,
  '/me/footprint': { visibility: 'private', count: 0, visits: [] },
  '/me/corrections': { items: [] },
  '/me/stories': { items: [] },
};
const needs = (path: string): Why | null =>
  path.startsWith('/me/footprint')
    ? 'visit'
    : path === '/game/board'
      ? 'points'
      : /^\/(me|submissions|uploads|stories|learning-posts)(\/|$)/.test(path)
        ? 'send'
        : null;

/**
 * The client the app uses. For a guest it answers "me" itself and holds a write that needs an
 * account until the person has signed in, then sends it. Closing the sheet rejects it as aborted,
 * so an optimistic change goes back. If signing in loads the page again, the app sends what was kept
 * (`Held` in src/app/shell/SessionLayout.tsx).
 */
export function guestAware(
  api: ApiClient,
  auth: Pick<AuthSession, 'guest' | 'ready' | 'getSnapshot' | 'gate'>,
  onSent: () => void,
): ApiClient {
  type Any = (path: string, init?: unknown) => Promise<unknown>;
  const wrap = (method: 'get' | 'post' | 'put' | 'patch' | 'delete') => {
    const send = api[method] as unknown as Any;
    return (async (path: string, ...init: unknown[]) => {
      if (!auth.guest) return send(path, ...init);
      await auth.ready;
      if (auth.getSnapshot().status !== 'signed-out') return send(path, ...init);
      if (method === 'get') return path in ANSWERS ? ANSWERS[path] : send(path, ...init);
      const why = needs(path);
      if (!why) return send(path, ...init);
      if (!(await auth.gate.ask(why, toHeld(method, path, init[0]))))
        throw new ApiError({ status: 0, code: 'aborted', operation: `${method} ${path}` });
      const result = await send(path, ...init);
      onSent();
      return result;
    }) as Any;
  };
  return {
    get: wrap('get') as unknown as ApiClient['get'],
    post: wrap('post') as unknown as ApiClient['post'],
    put: wrap('put') as unknown as ApiClient['put'],
    patch: wrap('patch') as unknown as ApiClient['patch'],
    delete: wrap('delete') as unknown as ApiClient['delete'],
    raw: api.raw,
  };
}

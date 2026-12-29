import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keepNote, readNotes } from '../lib/notes.ts';
import { closeMine } from '../lib/storage/mine.ts';
import { createAuthSession, type AuthSessionDeps } from './session.ts';
import { fakeChannel, fakeProvider, flush } from './test-utils.ts';
import type { AuthProvider, Session } from './types.ts';

beforeEach(() => {
  closeMine(); // the open drawer lives as long as the page, and these tests share one
  sessionStorage.clear();
  localStorage.clear();
});

type Provider = ReturnType<typeof fakeProvider>;

function setup(
  provider: Provider | (() => Promise<AuthProvider>),
  extra: Partial<AuthSessionDeps> = {},
) {
  const channel = fakeChannel();
  const navigate = vi.fn<(path: string) => void>();
  const load =
    typeof provider === 'function' ? provider : () => Promise.resolve<AuthProvider>(provider);
  const auth = createAuthSession({ kind: 'oidc', load, channel, navigate, ...extra });
  return { auth, channel, navigate };
}

/** A promise the test settles by hand. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('init', () => {
  it('starts loading, then signed in from the restored session', async () => {
    const { auth } = setup(fakeProvider());
    expect(auth.getSnapshot().status).toBe('loading');
    const snap = await auth.ready;
    expect(snap).toEqual({
      status: 'signed-in',
      sub: 'user-1',
      expiresAt: 5_000,
      returnTo: null,
      error: null,
      signedOut: null,
    });
    expect(auth.getSnapshot()).toBe(snap);
  });

  it('no session: signed out without an error', async () => {
    const { auth } = setup(fakeProvider({ init: () => Promise.resolve(null) }));
    expect(await auth.ready).toMatchObject({ status: 'signed-out', error: null });
  });

  it('adapter load failure: signed out with load_failed', async () => {
    const { auth } = setup(() => Promise.reject(new Error('chunk failed')));
    expect(await auth.ready).toMatchObject({ status: 'signed-out', error: 'load_failed' });
  });

  it('callback failure: signed out with callback_failed', async () => {
    const { auth } = setup(fakeProvider({ init: () => Promise.reject(new Error('bad state')) }));
    expect(await auth.ready).toMatchObject({ status: 'signed-out', error: 'callback_failed' });
  });

  it('notifies subscribers, and unsubscribe stops it', async () => {
    const { auth } = setup(fakeProvider());
    const cb = vi.fn();
    const off = auth.subscribe(cb);
    await auth.ready;
    expect(cb).toHaveBeenCalled();
    off();
    cb.mockClear();
    await auth.logout();
    expect(cb).not.toHaveBeenCalled();
  });

  it('loads the adapter once', async () => {
    const load = vi.fn(() => Promise.resolve<AuthProvider>(fakeProvider()));
    const { auth } = setup(load);
    await auth.ready;
    await auth.provider();
    await auth.apiAuth.getAccessToken();
    await auth.apiAuth.renew?.();
    expect(load).toHaveBeenCalledTimes(1);
  });
});

describe('return state', () => {
  it('is handed over once after the callback', async () => {
    const returnTo = { path: '/district/rajbari', scrollY: 300, draftId: 'd1' };
    const session: Session = { sub: 'user-1', expiresAt: 5_000, returnTo };
    const { auth } = setup(fakeProvider({ init: () => Promise.resolve(session) }));
    await auth.ready;
    expect(auth.getSnapshot().returnTo).toEqual(returnTo);
    expect(auth.consumeReturnTo()).toEqual(returnTo);
    expect(auth.consumeReturnTo()).toBeNull();
    expect(auth.getSnapshot().returnTo).toBeNull();
  });
});

describe('user change on a shared device', () => {
  it('purges with "user-changed" before the new user is signed in', async () => {
    localStorage.clear();
    const first = setup(fakeProvider());
    const purge1 = vi.fn();
    first.auth.onPurge(purge1);
    await first.auth.ready;
    expect(purge1).not.toHaveBeenCalled(); // first user on this device

    const order: string[] = [];
    const second = setup(
      fakeProvider({ init: () => Promise.resolve({ sub: 'user-2', expiresAt: 1 }) }),
    );
    second.auth.onPurge((reason) => {
      order.push(`purge:${reason}:${second.auth.getSnapshot().status}`);
    });
    second.auth.subscribe(() => order.push(`status:${second.auth.getSnapshot().status}`));
    await second.auth.ready;
    expect(order).toEqual(['purge:user-changed:loading', 'status:signed-in']);
  });

  it('the same user again: no purge', async () => {
    await setup(fakeProvider()).auth.ready;
    const again = setup(fakeProvider());
    const purge = vi.fn();
    again.auth.onPurge(purge);
    await again.auth.ready;
    expect(purge).not.toHaveBeenCalled();
  });

  it('after an explicit sign-out, the next user is not a "user change"', async () => {
    const a = setup(fakeProvider());
    await a.auth.ready;
    await a.auth.logout();
    const b = setup(fakeProvider({ init: () => Promise.resolve({ sub: 'user-2', expiresAt: 1 }) }));
    const purge = vi.fn();
    b.auth.onPurge(purge);
    await b.auth.ready;
    expect(purge).not.toHaveBeenCalled();
  });

  it('a session without a sub (cookie adapter) never purges for a user change', async () => {
    await setup(fakeProvider()).auth.ready;
    const c = setup(fakeProvider({ init: () => Promise.resolve({ sub: null, expiresAt: null }) }));
    const purge = vi.fn();
    c.auth.onPurge(purge);
    await c.auth.ready;
    expect(purge).not.toHaveBeenCalled();
  });
});

describe('expiry', () => {
  it('fires once per expiry, however many requests report it', async () => {
    const { auth } = setup(fakeProvider());
    const onExpired = vi.fn();
    auth.onExpired(onExpired);
    await auth.ready;
    auth.apiAuth.onSessionExpired?.();
    auth.apiAuth.onSessionExpired?.();
    auth.apiAuth.onSessionExpired?.();
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(auth.getSnapshot().status).toBe('expired');
  });

  it('the adapter can report it too (renew failed on its own)', async () => {
    const p = fakeProvider();
    const { auth } = setup(p);
    const onExpired = vi.fn();
    auth.onExpired(onExpired);
    await auth.ready;
    p.fireExpired();
    p.fireExpired();
    expect(onExpired).toHaveBeenCalledTimes(1);
  });

  it('is ignored while loading or signed out', async () => {
    const p = fakeProvider({ init: () => Promise.resolve(null) });
    const { auth } = setup(p);
    const onExpired = vi.fn();
    auth.onExpired(onExpired);
    auth.apiAuth.onSessionExpired?.(); // loading
    await auth.ready;
    p.fireExpired(); // signed out
    expect(onExpired).not.toHaveBeenCalled();
    expect(auth.getSnapshot().status).toBe('signed-out');
  });

  it('a successful renew ends the expiry, and the next expiry fires again', async () => {
    const { auth } = setup(fakeProvider());
    const onExpired = vi.fn();
    const off = auth.onExpired(onExpired);
    await auth.ready;
    auth.apiAuth.onSessionExpired?.();
    expect(await auth.apiAuth.renew?.()).toBe(true);
    expect(auth.getSnapshot()).toMatchObject({ status: 'signed-in', expiresAt: 9_000 });
    auth.apiAuth.onSessionExpired?.();
    expect(onExpired).toHaveBeenCalledTimes(2);
    off();
    await auth.apiAuth.renew?.();
    auth.apiAuth.onSessionExpired?.();
    expect(onExpired).toHaveBeenCalledTimes(2);
  });
});

describe('ApiAuth', () => {
  it('waits for init, then hands out the adapter token', async () => {
    const init = deferred<Session | null>();
    const { auth } = setup(fakeProvider({ init: () => init.promise }));
    const token = auth.apiAuth.getAccessToken();
    init.resolve({ sub: 'user-1', expiresAt: 1 });
    expect(await token).toBe('tok');
  });

  it('no token unless signed in (signed out or expired)', async () => {
    const getAccessToken = vi.fn(() => Promise.resolve<string | null>('tok'));
    const signedOut = setup(fakeProvider({ init: () => Promise.resolve(null), getAccessToken }));
    expect(await signedOut.auth.apiAuth.getAccessToken()).toBeNull();

    const expired = setup(fakeProvider({ getAccessToken }));
    await expired.auth.ready;
    expired.auth.apiAuth.onSessionExpired?.();
    expect(await expired.auth.apiAuth.getAccessToken()).toBeNull();
    expect(getAccessToken).not.toHaveBeenCalled();
  });

  it('concurrent renews share one adapter renew', async () => {
    const d = deferred<Session | null>();
    const renew = vi.fn(() => d.promise);
    const { auth } = setup(fakeProvider({ renew }));
    await auth.ready;
    const a = auth.apiAuth.renew?.();
    const b = auth.apiAuth.renew?.();
    d.resolve({ sub: 'user-1', expiresAt: 7_000 });
    expect(await Promise.all([a, b])).toEqual([true, true]);
    expect(renew).toHaveBeenCalledTimes(1);
    // The next one is a fresh renew.
    await auth.apiAuth.renew?.();
    expect(renew).toHaveBeenCalledTimes(2);
  });

  it('a renew that resolves null or throws is false and changes nothing', async () => {
    const renew = vi
      .fn<() => Promise<Session | null>>()
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error('invalid_grant'));
    const { auth } = setup(fakeProvider({ renew }));
    const before = await auth.ready;
    expect(await auth.apiAuth.renew?.()).toBe(false);
    expect(await auth.apiAuth.renew?.()).toBe(false);
    expect(auth.getSnapshot()).toBe(before);
  });

  it('bearer adapters: same-origin credentials and no CSRF hook', () => {
    const { auth } = setup(fakeProvider());
    expect(auth.apiAuth.credentials).toBe('same-origin');
    expect('getCsrfToken' in auth.apiAuth).toBe(false);
  });

  it('cookie adapter: credentials include and the CSRF token from the adapter', async () => {
    let token: string | null = 'csrf-1';
    const p = fakeProvider({
      kind: 'cookie',
      credentials: 'include',
      getAccessToken: () => Promise.resolve(null),
      getCsrfToken: () => token,
    });
    const { auth } = setup(p, { kind: 'cookie' });
    expect(auth.apiAuth.credentials).toBe('include');
    expect(auth.apiAuth.getCsrfToken?.()).toBeNull(); // adapter not loaded yet
    // The ApiClient awaits getAccessToken before it reads the CSRF token.
    expect(await auth.apiAuth.getAccessToken()).toBeNull();
    expect(auth.apiAuth.getCsrfToken?.()).toBe('csrf-1');
    token = 'csrf-2';
    expect(auth.apiAuth.getCsrfToken?.()).toBe('csrf-2');
  });

  it('cookie adapter that fails to load: no unhandled rejection, no CSRF token', async () => {
    const { auth } = setup(() => Promise.reject(new Error('chunk failed')), { kind: 'cookie' });
    expect(await auth.ready).toMatchObject({ error: 'load_failed' });
    await flush();
    expect(auth.apiAuth.getCsrfToken?.()).toBeNull();
    expect(await auth.apiAuth.getAccessToken()).toBeNull();
  });
});

describe('logout', () => {
  it('tells other tabs, purges, forgets the user, then lets the adapter navigate', async () => {
    const order: string[] = [];
    const logout = vi.fn(() => {
      order.push('adapter.logout');
      return Promise.resolve();
    });
    const { auth, channel } = setup(fakeProvider({ logout }));
    await auth.ready;
    expect(localStorage.getItem('bd.auth.sub')).not.toBeNull();
    auth.onPurge(async (reason) => {
      await flush(); // a slow store is still awaited before the navigation
      order.push(`purge:${reason}`);
    });
    await auth.logout();
    expect(channel.sent).toEqual(['signout']);
    expect(order).toEqual(['purge:sign-out', 'adapter.logout']);
    expect(localStorage.getItem('bd.auth.sub')).toBeNull();
    expect(auth.getSnapshot()).toMatchObject({
      status: 'signed-out',
      sub: null,
      expiresAt: null,
      signedOut: 'this-tab',
    });
  });

  it('a failing purge listener does not block the others or the sign-out', async () => {
    const logout = vi.fn(() => Promise.resolve());
    const { auth } = setup(fakeProvider({ logout }));
    await auth.ready;
    const second = vi.fn();
    auth.onPurge(() => Promise.reject(new Error('IndexedDB blocked')));
    auth.onPurge(() => {
      throw new Error('sync failure');
    });
    auth.onPurge(second);
    await auth.logout();
    expect(second).toHaveBeenCalledWith('sign-out');
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('a closed channel does not block the sign-out', async () => {
    const logout = vi.fn(() => Promise.resolve());
    const { auth, channel } = setup(fakeProvider({ logout }));
    channel.close();
    await auth.ready;
    await auth.logout();
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('purges and goes to /signin even when the adapter cannot load', async () => {
    const { auth, navigate } = setup(() => Promise.reject(new Error('offline')));
    const purge = vi.fn();
    auth.onPurge(purge);
    await auth.ready;
    await auth.logout();
    expect(purge).toHaveBeenCalledWith('sign-out');
    expect(navigate).toHaveBeenCalledWith('/signin');
    expect(auth.getSnapshot().signedOut).toBe('this-tab');
  });

  it('a removed purge listener is not called', async () => {
    const { auth } = setup(fakeProvider());
    const purge = vi.fn();
    const off = auth.onPurge(purge);
    off();
    await auth.ready;
    await auth.logout();
    expect(purge).not.toHaveBeenCalled();
  });
});

describe('sign-out in another tab', () => {
  it('drops the local session, purges and loads /signin without a new sign-in', async () => {
    const clearLocal = vi.fn(() => Promise.resolve());
    const login = vi.fn(() => Promise.resolve());
    const { auth, channel, navigate } = setup(fakeProvider({ clearLocal, login }));
    const purge = vi.fn();
    auth.onPurge(purge);
    await auth.ready;

    channel.peer().postMessage('signout'); // the other tab
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/signin'));
    expect(clearLocal).toHaveBeenCalledTimes(1);
    expect(purge).toHaveBeenCalledWith('sign-out');
    expect(login).not.toHaveBeenCalled();
    expect(auth.getSnapshot()).toMatchObject({
      status: 'signed-out',
      sub: null,
      signedOut: 'other-tab',
    });
    expect(await auth.apiAuth.getAccessToken()).toBeNull();
  });

  it('a tab with no session purges but does not navigate', async () => {
    const { auth, channel, navigate } = setup(fakeProvider({ init: () => Promise.resolve(null) }));
    const purge = vi.fn();
    auth.onPurge(purge);
    await auth.ready;
    channel.peer().postMessage('signout');
    await vi.waitFor(() => expect(purge).toHaveBeenCalledWith('sign-out'));
    await flush();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('a tab still restoring waits for init, so it ends signed out', async () => {
    const init = deferred<Session | null>();
    const { auth, channel, navigate } = setup(fakeProvider({ init: () => init.promise }));
    channel.peer().postMessage('signout');
    await flush();
    init.resolve({ sub: 'user-1', expiresAt: 1 });
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/signin'));
    expect(auth.getSnapshot().status).toBe('signed-out');
  });

  it('still purges when the adapter cannot load', async () => {
    const { auth, channel } = setup(() => Promise.reject(new Error('offline')));
    const purge = vi.fn();
    auth.onPurge(purge);
    await auth.ready;
    channel.peer().postMessage('signout');
    await vi.waitFor(() => expect(purge).toHaveBeenCalledWith('sign-out'));
  });

  it('ignores other messages', async () => {
    const clearLocal = vi.fn(() => Promise.resolve());
    const { auth, channel } = setup(fakeProvider({ clearLocal }));
    await auth.ready;
    channel.peer().postMessage('hello');
    channel.peer().postMessage({ type: 'signout' });
    await flush();
    expect(clearLocal).not.toHaveBeenCalled();
    expect(auth.getSnapshot().status).toBe('signed-in');
  });

  it('two sessions on one bus: logout in one signs the other out', async () => {
    const bus = fakeChannel();
    const navigateB = vi.fn<(path: string) => void>();
    const a = createAuthSession({
      kind: 'oidc',
      load: () => Promise.resolve<AuthProvider>(fakeProvider()),
      channel: bus,
      navigate: vi.fn(),
    });
    const b = createAuthSession({
      kind: 'oidc',
      load: () => Promise.resolve<AuthProvider>(fakeProvider()),
      channel: bus.peer(),
      navigate: navigateB,
    });
    await Promise.all([a.ready, b.ready]);
    await a.logout();
    await vi.waitFor(() => expect(b.getSnapshot().signedOut).toBe('other-tab'));
    expect(navigateB).toHaveBeenCalledWith('/signin');
    expect(a.getSnapshot().signedOut).toBe('this-tab');
  });
});

describe('default channel', () => {
  it('works without BroadcastChannel', async () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    try {
      const auth = createAuthSession({
        kind: 'oidc',
        load: () => Promise.resolve<AuthProvider>(fakeProvider()),
        navigate: vi.fn(),
      });
      await auth.ready;
      await auth.logout();
      expect(auth.getSnapshot().status).toBe('signed-out');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('login', () => {
  it('passes the options to the adapter', async () => {
    const login = vi.fn(() => Promise.resolve());
    const { auth } = setup(fakeProvider({ login }));
    await auth.login({ returnTo: { path: '/a', scrollY: 1 }, persona: 'moderator' });
    expect(login).toHaveBeenCalledWith({
      returnTo: { path: '/a', scrollY: 1 },
      persona: 'moderator',
    });
  });
});

describe('identify (GET /me user id, for adapters without a sub)', () => {
  const cookieSession = () =>
    setup(
      fakeProvider({
        kind: 'cookie',
        credentials: 'include',
        init: () => Promise.resolve({ sub: null, expiresAt: null }),
      }),
      { kind: 'cookie' },
    );

  it('purges when a different user signs in on this device', async () => {
    const first = cookieSession();
    await first.auth.identify('usr_a');
    const second = cookieSession();
    const purge = vi.fn();
    second.auth.onPurge(purge);
    await second.auth.identify('usr_b');
    expect(purge).toHaveBeenCalledWith('user-changed');
    expect(localStorage.getItem('bd.auth.sub')).not.toContain('usr_b');
  });

  it('the same user, the first user, or after a sign-out: no purge', async () => {
    const a = cookieSession();
    const purge = vi.fn();
    a.auth.onPurge(purge);
    await a.auth.identify('usr_a'); // first user on this device
    await a.auth.identify('usr_a'); // same user
    expect(purge).not.toHaveBeenCalled();
    await a.auth.logout();
    expect(purge).toHaveBeenCalledWith('sign-out');
    purge.mockClear();
    const b = cookieSession();
    b.auth.onPurge(purge);
    await b.auth.identify('usr_b');
    expect(purge).not.toHaveBeenCalled();
  });

  it('a no-op when the adapter knows the sub (no false purge from a different id space)', async () => {
    const { auth } = setup(fakeProvider()); // sub "user-1"
    const purge = vi.fn();
    auth.onPurge(purge);
    await auth.identify('usr_staff_demo');
    expect(purge).not.toHaveBeenCalled();
    expect(localStorage.getItem('bd.auth.sub')).not.toBeNull();
  });

  it('a no-op when signed out or given an empty id', async () => {
    const { auth } = setup(fakeProvider({ init: () => Promise.resolve(null) }));
    await auth.identify('usr_a');
    expect(localStorage.getItem('bd.auth.sub')).toBeNull();
    const c = cookieSession();
    await c.auth.identify('');
    expect(localStorage.getItem('bd.auth.sub')).toBeNull();
  });
});

describe('what a person keeps on this phone', () => {
  const as = (sub: string) =>
    setup(fakeProvider({ init: () => Promise.resolve({ sub, expiresAt: 1 }) }));
  const guest = () =>
    setup(
      fakeProvider({
        kind: 'password',
        credentials: 'include',
        init: () => Promise.resolve(null),
        adopt: () => Promise.resolve({ sub: null, expiresAt: null }),
      }),
      { kind: 'password', guest: true },
    );

  it('goes aside at sign-out and comes back at sign-in; a guest and others see nothing', async () => {
    const first = as('usr_a');
    await first.auth.ready;
    keepNote('82', 'আমার নোট');
    await first.auth.logout();
    expect(readNotes()).toEqual({});

    const other = as('usr_b');
    await other.auth.ready;
    expect(readNotes()).toEqual({});
    await other.auth.logout();

    await as('usr_a').auth.ready;
    expect(readNotes()).toEqual({ '82': 'আমার নোট' });
  });

  it('is open before the app hears that somebody has signed in', async () => {
    const { auth } = guest();
    await auth.ready;
    keepNote('82', 'সাইন ইনের আগে লেখা');
    const seen: unknown[] = [];
    auth.subscribe(() => seen.push([auth.getSnapshot().status, readNotes()]));
    await auth.enter('usr_a');
    expect(seen).toEqual([['signed-in', { '82': 'সাইন ইনের আগে লেখা' }]]);
    await auth.logout();
    expect(readNotes()).toEqual({});
  });

  it('opens once GET /me says who it is, where the adapter can’t see it', async () => {
    const cookie = () =>
      setup(fakeProvider({ init: () => Promise.resolve({ sub: null, expiresAt: null }) }));
    const a = cookie();
    await a.auth.identify('usr_a');
    keepNote('26', 'ঢাকা');
    await a.auth.logout();
    const b = cookie();
    await b.auth.ready;
    expect(readNotes()).toEqual({});
    await b.auth.identify('usr_a');
    expect(readNotes()).toEqual({ '26': 'ঢাকা' });
  });

  it('closes when the person signs out in another tab', async () => {
    const { auth, channel } = as('usr_a');
    await auth.ready;
    keepNote('82', 'আমার নোট');
    channel.peer().postMessage('signout');
    await vi.waitFor(() => expect(auth.getSnapshot().signedOut).toBe('other-tab'));
    expect(readNotes()).toEqual({});
  });
});

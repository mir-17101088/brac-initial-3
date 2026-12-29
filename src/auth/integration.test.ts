// @vitest-environment node
// Node's own fetch/Request/AbortController (jsdom's AbortSignal doesn't mix with undici), so
// window is stubbed with in-memory storages for src/auth.
//
// End to end through the real pieces: mock (or cookie) adapter -> session controller ->
// createApiClient -> a fake server that only accepts live mock tokens.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiClient, isApiError, type Me } from '../api/index.ts';
import { personaFromToken } from './adapters/personas.ts';
import { createCookieAdapter } from './adapters/cookie.ts';
import { createMockAdapter, type MockAuthProvider } from './adapters/mock.ts';
import { authConfig } from './config.ts';
import { createAuthSession, type AuthSession } from './session.ts';
import { fakeBrowser, fakeChannel, memoryStorage, type FakeBrowser } from './test-utils.ts';
import type { AuthProvider } from './types.ts';

const ME: Me = {
  user: {
    id: 'usr_editor_demo',
    name: 'নমুনা সম্পাদক',
    pin: '100246',
    designation: null,
    programme: null,
    email: null,
    posting_district_id: '82',
  },
  capabilities: ['content.read', 'review.read:82', 'review.decide:82'],
  prefs: {
    lang: 'bn',
    theme: 'system',
    data_saver: false,
    footprint_visibility: 'private',
    email_notifications: true,
  },
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const unauthenticated = () =>
  new Response(
    JSON.stringify({
      type: 'about:blank',
      title: 'Unauthenticated',
      status: 401,
      code: 'unauthenticated',
      request_id: 'srv-1',
    }),
    { status: 401, headers: { 'Content-Type': 'application/problem+json' } },
  );

/**
 * Accepts `Bearer mock.<persona>` only while the mock adapter's token is live. `rejectNext`
 * answers that many requests 401 whatever they carry (a token the IdP revoked early).
 */
function server(adapter: () => MockAuthProvider) {
  const calls: Request[] = [];
  const state = { rejectNext: 0 };
  const fetch = async (req: Request) => {
    calls.push(req);
    if (state.rejectNext > 0) {
      state.rejectNext--;
      return unauthenticated();
    }
    const bearer = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? null;
    const persona = personaFromToken(bearer);
    const live = await adapter().getAccessToken();
    if (!persona || bearer !== live) return unauthenticated();
    return json(ME);
  };
  return { calls, fetch, state };
}

let b: FakeBrowser;

beforeEach(() => {
  vi.stubGlobal('window', { sessionStorage: memoryStorage(), localStorage: memoryStorage() });
  b = fakeBrowser('/auth/callback?persona=moderator');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function signedInApp() {
  const adapter = createMockAdapter({ browser: b, ttlMs: 60_000 });
  const auth: AuthSession = createAuthSession({
    kind: 'mock',
    load: () => Promise.resolve<AuthProvider>(adapter),
    channel: fakeChannel(),
    navigate: vi.fn(),
  });
  const onExpired = vi.fn();
  auth.onExpired(onExpired);
  const srv = server(() => adapter);
  const api = createApiClient({
    baseUrl: 'https://app.test/api/v1',
    auth: auth.apiAuth,
    getLang: () => 'bn',
    isOnline: () => true,
    fetch: srv.fetch,
    sleep: () => Promise.resolve(),
  });
  await auth.ready;
  return { adapter, auth, api, onExpired, calls: srv.calls, srv: srv.state };
}

describe('mock adapter + session + ApiClient', () => {
  it('signs in through the callback and sends the persona token', async () => {
    const { auth, api, calls } = await signedInApp();
    expect(auth.getSnapshot()).toMatchObject({ status: 'signed-in', sub: 'mock:moderator' });
    expect(await api.get('/me')).toEqual(ME);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.headers.get('Authorization')).toBe('Bearer mock.moderator');
    expect(calls[0]?.credentials).toBe('include');
  });

  it('expired token: 401 -> one silent renew -> replay with the fresh token', async () => {
    const { adapter, auth, api, calls, onExpired } = await signedInApp();
    adapter.expireNow(); // renewable
    expect(await api.get('/me')).toEqual(ME);
    expect(calls).toHaveLength(2);
    expect(calls[0]?.headers.get('Authorization')).toBeNull();
    expect(calls[1]?.headers.get('Authorization')).toBe('Bearer mock.moderator');
    // The replay is the same request with a new X-Request-Id.
    expect(calls[1]?.headers.get('X-Request-Id')).not.toBe(calls[0]?.headers.get('X-Request-Id'));
    expect(onExpired).not.toHaveBeenCalled();
    expect(auth.getSnapshot().status).toBe('signed-in');
  });

  it('a live token the server rejects: renew, replay with the renewed session', async () => {
    const { auth, api, calls, srv, onExpired } = await signedInApp();
    const before = auth.getSnapshot().expiresAt ?? 0;
    srv.rejectNext = 1;
    expect(await api.get('/me')).toEqual(ME);
    expect(calls.map((c) => c.headers.get('Authorization'))).toEqual([
      'Bearer mock.moderator',
      'Bearer mock.moderator',
    ]);
    expect(auth.getSnapshot().expiresAt).toBeGreaterThanOrEqual(before);
    expect(onExpired).not.toHaveBeenCalled();
  });

  it('still 401 after the replay: session expired, no second renew', async () => {
    const { adapter, auth, api, calls, srv, onExpired } = await signedInApp();
    const renew = vi.spyOn(adapter, 'renew');
    srv.rejectNext = 2;
    const e = await api.get('/me').catch((err: unknown) => err);
    expect(isApiError(e) && e.status === 401).toBe(true);
    expect(calls).toHaveLength(2);
    expect(renew).toHaveBeenCalledTimes(1);
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(auth.getSnapshot().status).toBe('expired');
  });

  it('concurrent 401s share one renew', async () => {
    const { adapter, api, calls } = await signedInApp();
    const renew = vi.spyOn(adapter, 'renew');
    adapter.expireNow();
    const results = await Promise.all([api.get('/me'), api.get('/me'), api.get('/me')]);
    expect(results).toEqual([ME, ME, ME]);
    expect(renew).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(6);
  });

  it('renew impossible (no refresh): session-expired fires once, requests reject 401', async () => {
    const { adapter, auth, api, calls, onExpired } = await signedInApp();
    adapter.expireNow({ renewable: false });
    expect(onExpired).toHaveBeenCalledTimes(1); // the adapter noticed first
    const errors = await Promise.all([
      api.get('/me').catch((e: unknown) => e),
      api.get('/me').catch((e: unknown) => e),
    ]);
    for (const e of errors) {
      expect(isApiError(e) && e.status === 401 && e.code === 'unauthenticated').toBe(true);
    }
    expect(onExpired).toHaveBeenCalledTimes(1); // expire-once
    expect(auth.getSnapshot().status).toBe('expired');
    expect(calls.every((c) => !c.headers.has('Authorization'))).toBe(true);
  });

  it('expired, then signed in again: the requests work again', async () => {
    const first = await signedInApp();
    first.adapter.expireNow({ renewable: false });
    await first.api.get('/me').catch(() => undefined);
    expect(first.auth.getSnapshot().status).toBe('expired');

    // signInAgain -> mock login -> /auth/callback -> a fresh page load.
    await first.auth.login({
      returnTo: { path: '/review', scrollY: 0 },
      persona: 'moderator',
    });
    expect(b.assigned).toEqual(['/auth/callback?persona=moderator']);
    const second = await signedInApp();
    expect(second.auth.consumeReturnTo()).toEqual({ path: '/review', scrollY: 0 });
    expect(await second.api.get('/me')).toEqual(ME);
  });

  it('after logout no token is sent', async () => {
    const { auth, api, calls } = await signedInApp();
    await auth.logout();
    expect(b.assigned).toEqual(['/signin']);
    await api.get('/me').catch(() => undefined);
    expect(calls.every((c) => !c.headers.has('Authorization'))).toBe(true);
  });
});

describe('cookie adapter + session + ApiClient', () => {
  it('credentials include, no bearer, X-CSRF-Token on writes only', async () => {
    const cb = fakeBrowser('/district/rajbari');
    cb.cookies = 'theme=dark; XSRF-TOKEN=csrf%3D1';
    const cfg = authConfig({ VITE_AUTH_ADAPTER: 'cookie' }, 'https://app.test');
    const auth = createAuthSession({
      kind: 'cookie',
      load: () => Promise.resolve<AuthProvider>(createCookieAdapter(cfg, cb)),
      channel: fakeChannel(),
      navigate: vi.fn(),
    });
    const calls: Request[] = [];
    const api = createApiClient({
      baseUrl: 'https://app.test/api/v1',
      auth: auth.apiAuth,
      getLang: () => 'bn',
      isOnline: () => true,
      fetch: (req) => {
        calls.push(req);
        return Promise.resolve(json(ME));
      },
    });
    expect((await auth.ready).status).toBe('signed-in');
    await api.get('/me');
    await api.patch('/me/prefs', { body: { lang: 'en' } });
    expect(calls.map((c) => c.credentials)).toEqual(['include', 'include']);
    expect(calls.map((c) => c.headers.get('Authorization'))).toEqual([null, null]);
    expect(calls.map((c) => c.headers.get('X-CSRF-Token'))).toEqual([null, 'csrf=1']);
  });

  it('a 401 from the BFF: no renew endpoint, so the session expires once', async () => {
    const cb = fakeBrowser('/');
    cb.cookies = 'XSRF-TOKEN=c';
    const cfg = authConfig({ VITE_AUTH_ADAPTER: 'cookie' }, 'https://app.test');
    const auth = createAuthSession({
      kind: 'cookie',
      load: () => Promise.resolve<AuthProvider>(createCookieAdapter(cfg, cb)),
      channel: fakeChannel(),
      navigate: vi.fn(),
    });
    const onExpired = vi.fn();
    auth.onExpired(onExpired);
    const calls: Request[] = [];
    const api = createApiClient({
      baseUrl: 'https://app.test/api/v1',
      auth: auth.apiAuth,
      getLang: () => 'bn',
      isOnline: () => true,
      fetch: (req) => {
        calls.push(req);
        return Promise.resolve(unauthenticated());
      },
    });
    await auth.ready;
    await api.get('/me').catch(() => undefined);
    await api.get('/me').catch(() => undefined);
    expect(calls).toHaveLength(2); // no replay without a successful renew
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(auth.getSnapshot().status).toBe('expired');
  });
});

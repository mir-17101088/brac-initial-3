import type { UserManagerSettings } from 'oidc-client-ts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authConfig, type AuthConfig } from '../config.ts';
import { fakeBrowser, flush, type FakeBrowser } from '../test-utils.ts';
import { createOidcAdapter, oidcSettings, type OidcManager, type OidcUser } from './oidc.ts';

const CFG: AuthConfig = authConfig(
  { VITE_OIDC_ISSUER: 'https://sso.brac.test/realms/staff', VITE_OIDC_CLIENT_ID: 'directory-web' },
  'https://app.test',
);

function user(over: Partial<OidcUser> & { sub?: string } = {}): OidcUser {
  const { sub = 'user-1', ...rest } = over;
  return {
    access_token: 'at-1',
    refresh_token: 'rt-1',
    expires_at: 2_000,
    expired: false,
    state: undefined,
    profile: { sub },
    ...rest,
  };
}

/** A UserManager stand-in: the test sets `current` and scripts the calls. */
function fakeManager() {
  const expiring = new Set<() => void>();
  const expired = new Set<() => void>();
  const m = {
    current: null as OidcUser | null,
    settings: null as UserManagerSettings | null,
    getUser: vi.fn(() => Promise.resolve(m.current)),
    signinRedirect: vi.fn<(args: { state?: unknown }) => Promise<void>>(() => Promise.resolve()),
    signinRedirectCallback: vi.fn<(url?: string) => Promise<OidcUser>>(() =>
      Promise.resolve(user()),
    ),
    signinSilent: vi.fn(() => Promise.resolve<OidcUser | null>(user({ access_token: 'at-2' }))),
    signoutRedirect: vi.fn<(args?: { post_logout_redirect_uri?: string }) => Promise<void>>(() =>
      Promise.resolve(),
    ),
    removeUser: vi.fn(() => {
      m.current = null;
      return Promise.resolve();
    }),
    events: {
      addAccessTokenExpiring(cb: () => void) {
        expiring.add(cb);
        return () => expiring.delete(cb);
      },
      addAccessTokenExpired(cb: () => void) {
        expired.add(cb);
        return () => expired.delete(cb);
      },
    },
    raiseExpiring: () => expiring.forEach((cb) => cb()),
    raiseExpired: () => expired.forEach((cb) => cb()),
  };
  return m;
}

type FakeManager = ReturnType<typeof fakeManager>;

function setup(
  path = '/',
  cfg: AuthConfig = CFG,
): { b: FakeBrowser; m: FakeManager } & {
  adapter: ReturnType<typeof createOidcAdapter>;
} {
  const b = fakeBrowser(path);
  const m = fakeManager();
  const adapter = createOidcAdapter(cfg, {
    browser: b,
    createManager: (settings) => {
      m.settings = settings;
      return m satisfies OidcManager;
    },
  });
  return { adapter, b, m };
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

describe('settings', () => {
  it('code flow with offline_access, our callback and sign-in URIs, no iframe or session monitor', () => {
    const s = oidcSettings(CFG);
    expect(s).toMatchObject({
      authority: 'https://sso.brac.test/realms/staff',
      client_id: 'directory-web',
      redirect_uri: 'https://app.test/auth/callback',
      post_logout_redirect_uri: 'https://app.test/signin',
      response_type: 'code',
      scope: 'openid profile email offline_access',
      automaticSilentRenew: false,
      monitorSession: false,
      loadUserInfo: false,
      accessTokenExpiringNotificationTimeInSeconds: 60,
    });
    expect(s).not.toHaveProperty('client_secret');
    expect(s).not.toHaveProperty('silent_redirect_uri');
  });

  it('keeps the user and state in sessionStorage, never localStorage', async () => {
    const s = oidcSettings(CFG);
    await s.userStore?.set('probe-user', 'u');
    await s.stateStore?.set('probe-state', 's');
    expect(sessionStorage.getItem('oidc.probe-user')).toBe('u');
    expect(sessionStorage.getItem('oidc.probe-state')).toBe('s');
    expect(localStorage.length).toBe(0);
  });

  it('falls back to memory when sessionStorage is blocked', async () => {
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    const s = oidcSettings(CFG);
    await s.userStore?.set('probe', 'v');
    expect(await s.userStore?.get('probe')).toBe('v');
    expect(localStorage.length).toBe(0);
  });

  it('needs an issuer and a client id', () => {
    expect(() => createOidcAdapter(authConfig({}, 'https://app.test'))).toThrow(/VITE_OIDC_ISSUER/);
    expect(() =>
      createOidcAdapter(authConfig({ VITE_OIDC_ISSUER: 'https://sso.test' }, 'https://app.test')),
    ).toThrow(/VITE_OIDC_CLIENT_ID/);
  });

  it('passes the settings to the manager', () => {
    const { m, adapter } = setup();
    expect(m.settings?.redirect_uri).toBe('https://app.test/auth/callback');
    expect(adapter.kind).toBe('oidc');
    expect(adapter.credentials).toBe('same-origin');
    expect('getCsrfToken' in adapter).toBe(false);
  });
});

describe('init', () => {
  it('callback: exchanges the code and returns the return state from the OIDC state', async () => {
    const { adapter, m } = setup('/auth/callback?code=abc&state=xyz');
    const returnTo = { path: '/district/rajbari', scrollY: 640, sheet: 'contribute' };
    m.signinRedirectCallback.mockResolvedValueOnce(user({ state: returnTo }));
    expect(await adapter.init()).toEqual({ sub: 'user-1', expiresAt: 2_000_000, returnTo });
    expect(m.signinRedirectCallback).toHaveBeenCalledWith(
      'https://app.test/auth/callback?code=abc&state=xyz',
    );
  });

  it('callback: an unsafe return path becomes "/"', async () => {
    const { adapter, m } = setup('/auth/callback?code=abc&state=xyz');
    m.signinRedirectCallback.mockResolvedValueOnce(
      user({ state: { path: '//evil.com/phish', scrollY: 0 } }),
    );
    expect((await adapter.init())?.returnTo).toEqual({ path: '/', scrollY: 0 });
  });

  it('callback without a state: no return state', async () => {
    const { adapter } = setup('/auth/callback?code=abc&state=xyz');
    const s = await adapter.init();
    expect(s).toEqual({ sub: 'user-1', expiresAt: 2_000_000 });
  });

  it('callback with an IdP error rejects (the session shows callback_failed)', async () => {
    const { adapter, m } = setup('/auth/callback?error=access_denied&state=xyz');
    m.signinRedirectCallback.mockRejectedValueOnce(new Error('access_denied'));
    await expect(adapter.init()).rejects.toThrow('access_denied');
  });

  it('/auth/callback without code or error is not a callback', async () => {
    const { adapter, m } = setup('/auth/callback');
    expect(await adapter.init()).toBeNull();
    expect(m.signinRedirectCallback).not.toHaveBeenCalled();
  });

  it('a code parameter on another path is not a callback', async () => {
    const { adapter, m } = setup('/search?code=abc');
    await adapter.init();
    expect(m.signinRedirectCallback).not.toHaveBeenCalled();
  });

  it('restores a live session from sessionStorage without a redirect', async () => {
    const { adapter, m, b } = setup('/district/rajbari');
    m.current = user();
    expect(await adapter.init()).toEqual({ sub: 'user-1', expiresAt: 2_000_000 });
    expect(m.signinSilent).not.toHaveBeenCalled();
    expect(b.assigned).toEqual([]);
  });

  it('no stored user: null, no redirect', async () => {
    const { adapter, m, b } = setup();
    expect(await adapter.init()).toBeNull();
    expect(m.signinRedirect).not.toHaveBeenCalled();
    expect(b.assigned).toEqual([]);
  });

  it('an expired user with a refresh token renews', async () => {
    const { adapter, m } = setup();
    m.current = user({ expired: true });
    expect(await adapter.init()).toEqual({ sub: 'user-1', expiresAt: 2_000_000 });
    expect(m.signinSilent).toHaveBeenCalledTimes(1);
    expect(m.removeUser).not.toHaveBeenCalled();
  });

  it('an expired user without a refresh token is dropped (no iframe renew)', async () => {
    const { adapter, m } = setup();
    m.current = user({ expired: true, refresh_token: undefined });
    expect(await adapter.init()).toBeNull();
    expect(m.signinSilent).not.toHaveBeenCalled();
    expect(m.removeUser).toHaveBeenCalledTimes(1);
  });

  it('an expired user whose refresh fails is dropped', async () => {
    const { adapter, m } = setup();
    m.current = user({ expired: true });
    m.signinSilent.mockRejectedValueOnce(new Error('invalid_grant'));
    expect(await adapter.init()).toBeNull();
    expect(m.removeUser).toHaveBeenCalledTimes(1);
  });

  it('expires_at missing: expiresAt null', async () => {
    const { adapter, m } = setup();
    m.current = user({ expires_at: undefined });
    expect(await adapter.init()).toEqual({ sub: 'user-1', expiresAt: null });
  });
});

describe('renew (refresh token only)', () => {
  it('uses the refresh token', async () => {
    const { adapter, m } = setup();
    m.current = user();
    m.signinSilent.mockResolvedValueOnce(user({ expires_at: 5_000 }));
    expect(await adapter.renew()).toEqual({ sub: 'user-1', expiresAt: 5_000_000 });
  });

  it('no refresh token: null without calling signinSilent (it would try an iframe)', async () => {
    const { adapter, m } = setup();
    m.current = user({ refresh_token: undefined });
    expect(await adapter.renew()).toBeNull();
    m.current = null;
    expect(await adapter.renew()).toBeNull();
    expect(m.signinSilent).not.toHaveBeenCalled();
  });

  it('a failed or empty refresh is null', async () => {
    const { adapter, m } = setup();
    m.current = user();
    m.signinSilent.mockRejectedValueOnce(new Error('invalid_grant'));
    expect(await adapter.renew()).toBeNull();
    m.signinSilent.mockResolvedValueOnce(null);
    expect(await adapter.renew()).toBeNull();
    m.getUser.mockRejectedValueOnce(new Error('storage'));
    expect(await adapter.renew()).toBeNull();
  });
});

describe('expiry events', () => {
  it('60 s before expiry: renews, and reports expiry only when that fails', async () => {
    const { adapter, m } = setup();
    const expired = vi.fn();
    adapter.onSessionExpired(expired);
    m.current = user();
    m.raiseExpiring();
    await flush();
    expect(m.signinSilent).toHaveBeenCalledTimes(1);
    expect(expired).not.toHaveBeenCalled();

    m.signinSilent.mockRejectedValueOnce(new Error('invalid_grant'));
    m.raiseExpiring();
    await flush();
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it('no refresh token: the expiring event reports expiry (session-expired sheet)', async () => {
    const { adapter, m } = setup();
    const expired = vi.fn();
    adapter.onSessionExpired(expired);
    m.current = user({ refresh_token: undefined });
    m.raiseExpiring();
    await flush();
    expect(m.signinSilent).not.toHaveBeenCalled();
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it('the expired event reports expiry unless a renew already replaced the user', async () => {
    const { adapter, m } = setup();
    const expired = vi.fn();
    const off = adapter.onSessionExpired(expired);
    m.current = user(); // renewed in the meantime
    m.raiseExpired();
    await flush();
    expect(expired).not.toHaveBeenCalled();

    m.current = user({ expired: true });
    m.raiseExpired();
    await flush();
    expect(expired).toHaveBeenCalledTimes(1);

    m.current = null;
    m.raiseExpired();
    await flush();
    expect(expired).toHaveBeenCalledTimes(2);

    m.getUser.mockRejectedValueOnce(new Error('storage'));
    m.raiseExpired();
    await flush();
    expect(expired).toHaveBeenCalledTimes(3);

    off();
    m.current = null;
    m.raiseExpired();
    await flush();
    expect(expired).toHaveBeenCalledTimes(3);
  });
});

describe('login and logout', () => {
  it('login: redirect with the return state in the OIDC state', async () => {
    const { adapter, m } = setup();
    const returnTo = { path: '/district/rajbari', scrollY: 10, draftId: 'd1' };
    await adapter.login({ returnTo });
    expect(m.signinRedirect).toHaveBeenCalledWith({ state: returnTo });
  });

  it('login without a return state comes back to the current path and query', async () => {
    const { adapter, m } = setup('/district/rajbari?tab=offices');
    await adapter.login();
    expect(m.signinRedirect).toHaveBeenCalledWith({
      state: { path: '/district/rajbari?tab=offices', scrollY: 0 },
    });
  });

  it('logout: IdP end-session back to /signin', async () => {
    const { adapter, m, b } = setup();
    await adapter.logout();
    expect(m.signoutRedirect).toHaveBeenCalledWith({
      post_logout_redirect_uri: 'https://app.test/signin',
    });
    expect(b.assigned).toEqual([]);
  });

  it('logout without an end-session endpoint: drops the user and goes to /signin', async () => {
    const { adapter, m, b } = setup();
    m.current = user();
    m.signoutRedirect.mockRejectedValueOnce(new Error('No end session endpoint'));
    await adapter.logout();
    expect(m.removeUser).toHaveBeenCalledTimes(1);
    expect(b.assigned).toEqual(['/signin']);
  });

  it('logout still navigates when removeUser fails too', async () => {
    const { adapter, m, b } = setup();
    m.signoutRedirect.mockRejectedValueOnce(new Error('offline'));
    m.removeUser.mockRejectedValueOnce(new Error('storage'));
    await adapter.logout();
    expect(b.assigned).toEqual(['/signin']);
  });

  it('clearLocal removes the user without contacting the IdP', async () => {
    const { adapter, m } = setup();
    m.current = user();
    await adapter.clearLocal();
    expect(m.removeUser).toHaveBeenCalledTimes(1);
    expect(m.signoutRedirect).not.toHaveBeenCalled();
  });
});

describe('getAccessToken', () => {
  it('the live token, or null when expired or signed out', async () => {
    const { adapter, m } = setup();
    m.current = user();
    expect(await adapter.getAccessToken()).toBe('at-1');
    m.current = user({ expired: true });
    expect(await adapter.getAccessToken()).toBeNull();
    m.current = null;
    expect(await adapter.getAccessToken()).toBeNull();
  });
});

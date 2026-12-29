import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authConfig, CALLBACK_PATH, OIDC_SCOPE, parseKind, SIGNIN_PATH } from './config.ts';
import { createAuth, loadAdapter } from './load.ts';

beforeEach(() => {
  sessionStorage.clear();
  // createAuth() would open a real BroadcastChannel; these tests don't need one.
  vi.stubGlobal('BroadcastChannel', undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('config', () => {
  it('oidc is the default; cookie and mock only when named exactly', () => {
    expect(parseKind(undefined)).toBe('oidc');
    expect(parseKind('')).toBe('oidc');
    expect(parseKind('oidc')).toBe('oidc');
    expect(parseKind('cookie')).toBe('cookie');
    expect(parseKind('mock')).toBe('mock');
    expect(parseKind('MOCK')).toBe('oidc');
    expect(parseKind('bff')).toBe('oidc');
  });

  it('builds the config from the public env', () => {
    expect(
      authConfig(
        {
          VITE_AUTH_ADAPTER: 'cookie',
          VITE_OIDC_ISSUER: 'https://sso.test',
          VITE_OIDC_CLIENT_ID: 'web',
          VITE_AUTH_CSRF_COOKIE: 'bd_csrf',
        },
        'https://app.test',
      ),
    ).toEqual({
      kind: 'cookie',
      origin: 'https://app.test',
      oidc: { issuer: 'https://sso.test', clientId: 'web', scope: OIDC_SCOPE },
      cookie: { loginPath: '/auth/login', logoutPath: '/auth/logout', csrfCookie: 'bd_csrf' },
      guest: false,
      sso: false,
    });
  });

  it('defaults: empty OIDC values and the XSRF-TOKEN cookie (an empty name counts as unset)', () => {
    const cfg = authConfig({ VITE_AUTH_CSRF_COOKIE: '' }, 'https://app.test');
    expect(cfg.oidc).toEqual({ issuer: '', clientId: '', scope: OIDC_SCOPE });
    expect(cfg.cookie.csrfCookie).toBe('XSRF-TOKEN');
  });

  it('fixed paths and scope', () => {
    expect(CALLBACK_PATH).toBe('/auth/callback');
    expect(SIGNIN_PATH).toBe('/signin');
    expect(OIDC_SCOPE.split(' ')).toEqual(['openid', 'profile', 'email', 'offline_access']);
  });
});

describe('loadAdapter', () => {
  it('cookie', async () => {
    const p = await loadAdapter(authConfig({ VITE_AUTH_ADAPTER: 'cookie' }, 'https://app.test'));
    expect(p.kind).toBe('cookie');
    expect(p.credentials).toBe('include');
  });

  it('mock (present in test and mock builds)', async () => {
    const p = await loadAdapter(authConfig({ VITE_AUTH_ADAPTER: 'mock' }, 'https://app.test'));
    expect(p.kind).toBe('mock');
  });

  it('oidc', async () => {
    const p = await loadAdapter(
      authConfig(
        { VITE_OIDC_ISSUER: 'https://sso.test', VITE_OIDC_CLIENT_ID: 'web' },
        'https://app.test',
      ),
    );
    expect(p.kind).toBe('oidc');
  });

  it('oidc without its env rejects (the session reports load_failed)', async () => {
    await expect(loadAdapter(authConfig({}, 'https://app.test'))).rejects.toThrow(
      /VITE_OIDC_ISSUER/,
    );
  });
});

describe('createAuth', () => {
  it('uses the given env and origin', async () => {
    const auth = createAuth({ env: { VITE_AUTH_ADAPTER: 'mock' }, origin: 'https://app.test' });
    expect(auth.kind).toBe('mock');
    expect(await auth.ready).toMatchObject({ status: 'signed-out', error: null });
    expect((await auth.provider()).kind).toBe('mock');
  });

  it('a misconfigured oidc build ends signed out with load_failed', async () => {
    const auth = createAuth({ env: {} });
    expect(auth.kind).toBe('oidc');
    expect(await auth.ready).toMatchObject({ status: 'signed-out', error: 'load_failed' });
  });

  it('reads import.meta.env by default', async () => {
    const auth = createAuth();
    const expected = parseKind(import.meta.env.VITE_AUTH_ADAPTER);
    expect(auth.kind).toBe(expected);
    await auth.ready;
  });
});

// Lazy adapter loading. Each adapter is a dynamic import, so oidc-client-ts and the mock
// personas stay out of the main chunk. The mock branch is behind a build-time literal: in a
// build without VITE_AUTH_ADAPTER=mock the minifier drops it and no mock chunk is emitted
// (§9: production bundles must not contain the mock adapter).
import { authConfig, type AuthConfig, type AuthEnv } from './config.ts';
import { createAuthSession, type AuthSession } from './session.ts';
import type { AuthProvider } from './types.ts';

const MOCK_BUILD = import.meta.env.VITE_AUTH_ADAPTER === 'mock' || import.meta.env.MODE === 'test';

export function loadAdapter(cfg: AuthConfig): Promise<AuthProvider> {
  switch (cfg.kind) {
    case 'cookie':
      return import('./adapters/cookie.ts').then((m) => m.createCookieAdapter(cfg));
    case 'password':
      return import('./adapters/password.ts').then((m) => m.createPasswordAdapter(cfg));
    case 'mock':
      if (MOCK_BUILD)
        return import('./adapters/mock.ts').then((m) => m.createMockAdapter({ guest: cfg.guest }));
      return Promise.reject(new Error('The mock auth adapter is not in this build'));
    default:
      return import('./adapters/oidc.ts').then((m) => m.createOidcAdapter(cfg));
  }
}

export interface CreateAuthOptions {
  env?: AuthEnv;
  origin?: string;
}

/** One per app, created by the shell (F9) before the router. */
export function createAuth(opts: CreateAuthOptions = {}): AuthSession {
  const env: AuthEnv = opts.env ?? {
    VITE_AUTH_ADAPTER: import.meta.env.VITE_AUTH_ADAPTER,
    VITE_OIDC_ISSUER: import.meta.env.VITE_OIDC_ISSUER,
    VITE_OIDC_CLIENT_ID: import.meta.env.VITE_OIDC_CLIENT_ID,
    VITE_AUTH_CSRF_COOKIE: import.meta.env.VITE_AUTH_CSRF_COOKIE,
    VITE_GUEST: import.meta.env.VITE_GUEST,
    VITE_AUTH_SSO: import.meta.env.VITE_AUTH_SSO,
  };
  const cfg = authConfig(env, opts.origin ?? window.location.origin);
  const own = cfg.kind === 'password' || cfg.kind === 'mock';
  return createAuthSession({
    kind: cfg.kind,
    load: () => loadAdapter(cfg),
    guest: cfg.guest,
    methods: { password: own, sso: !own || cfg.sso },
  });
}

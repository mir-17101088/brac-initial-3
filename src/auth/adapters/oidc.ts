// OIDC adapter (ARCHITECTURE §4): authorisation code + PKCE S256 through oidc-client-ts.
// This module is only reached through a dynamic import in ../index.ts, so oidc-client-ts lives
// in its own lazy chunk and never in the main bundle.
//
// - User and state stores: sessionStorage (never localStorage). The token dies with the tab.
// - Renew: refresh-token rotation only, 60 s before expiry and on the first 401. No iframe
//   renew: without a refresh token, renew fails and the session-expired flow sends the user
//   through a normal redirect (silent at the IdP while its SSO cookie lives).
import {
  InMemoryWebStorage,
  UserManager,
  WebStorageStateStore,
  type UserManagerSettings,
} from 'oidc-client-ts';
import { CALLBACK_PATH, SIGNIN_PATH, type AuthConfig } from '../config.ts';
import { sessionStore, toReturnState } from '../storage.ts';
import type { AuthProvider, LoginOptions, Session } from '../types.ts';
import { browser as defaultBrowser, currentPath, type BrowserDeps } from './browser.ts';

/** The slice of oidc-client-ts's User the adapter reads. */
export interface OidcUser {
  access_token: string;
  refresh_token?: string | undefined;
  expires_at?: number | undefined;
  readonly expired: boolean | undefined;
  readonly state: unknown;
  profile: { sub: string };
}

/** The slice of UserManager the adapter calls (a fake implements it in tests). */
export interface OidcManager {
  getUser(): Promise<OidcUser | null>;
  signinRedirect(args: { state?: unknown }): Promise<void>;
  signinRedirectCallback(url?: string): Promise<OidcUser>;
  signinSilent(): Promise<OidcUser | null>;
  signoutRedirect(args?: { post_logout_redirect_uri?: string }): Promise<void>;
  removeUser(): Promise<void>;
  events: {
    addAccessTokenExpiring(cb: () => void): () => void;
    addAccessTokenExpired(cb: () => void): () => void;
  };
}

export interface OidcDeps {
  browser?: BrowserDeps;
  createManager?: (settings: UserManagerSettings) => OidcManager;
}

export function oidcSettings(cfg: AuthConfig): UserManagerSettings {
  const store = new WebStorageStateStore({ store: sessionStore() ?? new InMemoryWebStorage() });
  return {
    authority: cfg.oidc.issuer,
    client_id: cfg.oidc.clientId,
    redirect_uri: cfg.origin + CALLBACK_PATH,
    post_logout_redirect_uri: cfg.origin + SIGNIN_PATH,
    response_type: 'code', // PKCE S256 is oidc-client-ts's default for the code flow
    scope: cfg.oidc.scope,
    userStore: store,
    stateStore: store,
    automaticSilentRenew: false, // we renew ourselves, refresh token only
    monitorSession: false, // no check-session iframe
    loadUserInfo: false, // the app reads the user from GET /me
    accessTokenExpiringNotificationTimeInSeconds: 60,
  };
}

function toSession(u: OidcUser): Session {
  return { sub: u.profile.sub, expiresAt: u.expires_at ? u.expires_at * 1000 : null };
}

function isCallback(b: BrowserDeps): boolean {
  const l = b.location();
  return l.pathname === CALLBACK_PATH && /[?&](code|error)=/.test(l.search);
}

export function createOidcAdapter(cfg: AuthConfig, deps: OidcDeps = {}): AuthProvider {
  if (!cfg.oidc.issuer || !cfg.oidc.clientId) {
    throw new Error('VITE_OIDC_ISSUER and VITE_OIDC_CLIENT_ID are required for the oidc adapter');
  }
  const b = deps.browser ?? defaultBrowser;
  const mgr: OidcManager = deps.createManager
    ? deps.createManager(oidcSettings(cfg))
    : new UserManager(oidcSettings(cfg));
  const expiredCbs = new Set<() => void>();
  const fireExpired = () => expiredCbs.forEach((cb) => cb());

  const renew = async (): Promise<Session | null> => {
    try {
      const user = await mgr.getUser();
      if (!user?.refresh_token) return null; // never fall through to iframe renew
      const fresh = await mgr.signinSilent();
      return fresh ? toSession(fresh) : null;
    } catch {
      return null;
    }
  };

  mgr.events.addAccessTokenExpiring(() => {
    void renew().then((s) => {
      if (!s) fireExpired();
    });
  });
  mgr.events.addAccessTokenExpired(() => {
    void mgr.getUser().then((u) => {
      if (!u || u.expired) fireExpired();
    }, fireExpired);
  });

  return {
    kind: 'oidc',
    credentials: 'same-origin',

    async init() {
      if (isCallback(b)) {
        const user = await mgr.signinRedirectCallback(b.location().href);
        const returnTo = toReturnState(user.state);
        return returnTo ? { ...toSession(user), returnTo } : toSession(user);
      }
      const user = await mgr.getUser();
      if (!user) return null;
      if (!user.expired) return toSession(user);
      const renewed = await renew();
      if (!renewed) await mgr.removeUser();
      return renewed;
    },

    async login(opts?: LoginOptions) {
      const returnTo = opts?.returnTo ?? { path: currentPath(b), scrollY: 0 };
      await mgr.signinRedirect({ state: returnTo });
    },

    async logout() {
      try {
        await mgr.signoutRedirect({ post_logout_redirect_uri: cfg.origin + SIGNIN_PATH });
      } catch {
        // The IdP has no end-session endpoint (or is unreachable): drop the session here.
        await mgr.removeUser().catch(() => undefined);
        b.assign(SIGNIN_PATH);
      }
    },

    async getAccessToken() {
      const user = await mgr.getUser();
      return user && !user.expired ? user.access_token : null;
    },

    renew,

    onSessionExpired(cb) {
      expiredCbs.add(cb);
      return () => expiredCbs.delete(cb);
    },

    async clearLocal() {
      await mgr.removeUser();
    },
  };
}

export default createOidcAdapter;

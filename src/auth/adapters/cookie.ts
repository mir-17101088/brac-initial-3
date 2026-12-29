// Cookie (BFF) adapter (ARCHITECTURE §4): the backend holds the tokens and the browser only has
// an HttpOnly session cookie, so JS never sees a token. Endpoints (the backend implements them;
// they are outside the OpenAPI contract because they are browser navigations, not API calls):
//   GET  /auth/login?return_to=/auth/callback   starts sign-in at the IdP, comes back to the app
//   POST /auth/logout  (form field csrf_token)  ends the session, redirects to /signin
// Writes carry X-CSRF-Token from the non-HttpOnly CSRF cookie (ApiClient, via getCsrfToken).
import { CALLBACK_PATH, type AuthConfig } from '../config.ts';
import { saveReturnState, takeReturnState } from '../storage.ts';
import type { AuthProvider, LoginOptions, Session } from '../types.ts';
import { browser as defaultBrowser, currentPath, readCookie, type BrowserDeps } from './browser.ts';

export function createCookieAdapter(
  cfg: AuthConfig,
  b: BrowserDeps = defaultBrowser,
): AuthProvider {
  const csrf = () => readCookie(b.cookie(), cfg.cookie.csrfCookie);

  return {
    kind: 'cookie',
    credentials: 'include',

    init() {
      const returnTo = b.location().pathname === CALLBACK_PATH ? takeReturnState() : undefined;
      // The session cookie is HttpOnly, so the CSRF cookie (set with it) is the only local sign
      // of a session. GET /me then confirms it; a 401 there ends in the sign-in flow.
      if (!csrf()) return Promise.resolve(null);
      const s: Session = { sub: null, expiresAt: null };
      if (returnTo) s.returnTo = returnTo;
      return Promise.resolve(s);
    },

    login(opts?: LoginOptions) {
      saveReturnState(opts?.returnTo ?? { path: currentPath(b), scrollY: 0 });
      b.assign(`${cfg.cookie.loginPath}?return_to=${encodeURIComponent(CALLBACK_PATH)}`);
      return Promise.resolve();
    },

    logout() {
      b.postForm(cfg.cookie.logoutPath, { csrf_token: csrf() ?? '' });
      return Promise.resolve();
    },

    getAccessToken: () => Promise.resolve(null),
    // No refresh endpoint in the contract: the BFF refreshes on its own side. A 401 means the
    // BFF session is gone.
    renew: () => Promise.resolve(null),
    onSessionExpired: () => () => undefined,
    clearLocal: () => Promise.resolve(),
    getCsrfToken: csrf,
  };
}

export default createCookieAdapter;

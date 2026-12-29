// Own accounts (PIN or office e-mail and password, api/paths/account.yaml). Like the cookie adapter:
// the server holds the session in an HttpOnly cookie, this code sees only the CSRF cookie that comes
// with it. No password and no token is ever kept. Signing in happens in the app's own form
// (session.enter()), so login() only opens the sign-in page, or BRAC's single sign-on if that is on.
import { CALLBACK_PATH, SIGNIN_PATH, type AuthConfig } from '../config.ts';
import { saveReturnState, takeReturnState } from '../storage.ts';
import type { AuthProvider, LoginOptions, Session } from '../types.ts';
import { browser as defaultBrowser, currentPath, readCookie, type BrowserDeps } from './browser.ts';

export function createPasswordAdapter(
  cfg: AuthConfig,
  b: BrowserDeps = defaultBrowser,
): AuthProvider {
  const csrf = () => readCookie(b.cookie(), cfg.cookie.csrfCookie);
  const here = (): Session | null => (csrf() ? { sub: null, expiresAt: null } : null);
  return {
    kind: 'password',
    credentials: 'include',
    init() {
      const returnTo = b.location().pathname === CALLBACK_PATH ? takeReturnState() : undefined;
      const s = here();
      return Promise.resolve(s && returnTo ? { ...s, returnTo } : s);
    },
    adopt: () => Promise.resolve(here()),
    login(opts?: LoginOptions) {
      saveReturnState(opts?.returnTo ?? { path: currentPath(b), scrollY: 0 });
      b.assign(
        cfg.sso
          ? `${cfg.cookie.loginPath}?return_to=${encodeURIComponent(CALLBACK_PATH)}`
          : SIGNIN_PATH,
      );
      return Promise.resolve();
    },
    // The session has already been ended through DELETE /account/session (session.logout()).
    logout() {
      b.assign(cfg.guest ? '/' : SIGNIN_PATH);
      return Promise.resolve();
    },
    getAccessToken: () => Promise.resolve(null),
    renew: () => Promise.resolve(null),
    onSessionExpired: () => () => undefined,
    clearLocal: () => Promise.resolve(),
    getCsrfToken: csrf,
  };
}

export default createPasswordAdapter;

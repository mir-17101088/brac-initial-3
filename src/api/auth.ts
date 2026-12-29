/**
 * What the ApiClient needs from auth. src/auth implements it from its
 * adapters and the app shell passes it to createApiClient; src/api never imports src/auth.
 *
 * - oidc adapter: getAccessToken returns the in-memory token; renew does one silent
 *   refresh-token renew; credentials stays 'same-origin'.
 * - cookie (BFF) adapter: getAccessToken returns null; credentials 'include'; getCsrfToken
 *   reads the CSRF cookie, sent as X-CSRF-Token on writes; renew may call the BFF's refresh.
 * - mock adapter: a persona token, or null.
 */
export interface ApiAuth {
  /** Token for `Authorization: Bearer`, or null (cookie adapter, or signed out). */
  getAccessToken(): Promise<string | null>;
  /**
   * After a 401: one silent renew. Resolve true when a fresh token or session is ready; the
   * client then replays the request once. Concurrent 401s share one renew.
   */
  renew?(): Promise<boolean>;
  /**
   * Called when a request is still 401 after the renew (or no renew exists): open the
   * SessionExpiredSheet and keep drafts. May fire once per failing request; debounce there.
   */
  onSessionExpired?(): void;
  /** fetch credentials mode; 'include' for the cookie adapter. Default 'same-origin'. */
  credentials?: 'include' | 'same-origin' | 'omit';
  /** Cookie adapter only: the CSRF token sent as X-CSRF-Token on non-GET requests. */
  getCsrfToken?(): string | null;
}

// Auth types (ARCHITECTURE §4). The app imports only src/auth/index.ts; adapters live in
// ./adapters and are loaded lazily, so oidc-client-ts never reaches the main chunk.

export type AuthKind = 'oidc' | 'cookie' | 'password' | 'mock';

/** What the sign-in page offers: own accounts, BRAC's single sign-on, or both. */
export interface AuthMethods {
  password: boolean;
  sso: boolean;
}

/** Where to put the user back after a sign-in redirect (§4 session-expired flow). */
export interface ReturnState {
  path: string;
  scrollY: number;
  sheet?: string;
  draftId?: string;
}

/** What an adapter knows about the session. Capabilities come from GET /me, not from here. */
export interface Session {
  /** Stable subject id. null when the adapter can't see it (cookie adapter). */
  sub: string | null;
  /** Access-token expiry, epoch ms. null when unknown (cookie adapter). */
  expiresAt: number | null;
  /** Set only on the first init() after a sign-in callback. */
  returnTo?: ReturnState;
}

export interface LoginOptions {
  returnTo?: ReturnState;
  /** Mock adapter only: the persona to sign in as (default "staff"). Ignored elsewhere. */
  persona?: string;
}

/**
 * One adapter. §4 names init/login/logout/getAccessToken/onSessionExpired; renew, clearLocal,
 * credentials and getCsrfToken are what the session controller and the ApiClient also need.
 */
export interface AuthProvider {
  readonly kind: AuthKind;
  /** Handles the sign-in callback or restores this tab's session. Never redirects. */
  init(): Promise<Session | null>;
  /** Own accounts: the server has just set the session cookies; use that session from now on. */
  adopt?(): Promise<Session | null>;
  /** Full-page redirect to the IdP (or BFF / persona callback). */
  login(opts?: LoginOptions): Promise<void>;
  /** IdP end-session (or BFF logout) after the local session is dropped. Navigates away. */
  logout(): Promise<void>;
  /** Bearer token, or null (cookie adapter, or signed out). */
  getAccessToken(): Promise<string | null>;
  /** One silent renew (refresh-token rotation). Resolves the fresh session, or null. */
  renew(): Promise<Session | null>;
  /** The adapter noticed on its own that the session ended (token expired, renew failed). */
  onSessionExpired(cb: () => void): () => void;
  /** Forget the local session without contacting the IdP (sign-out from another tab). */
  clearLocal(): Promise<void>;
  readonly credentials: 'include' | 'same-origin';
  getCsrfToken?(): string | null;
}

export type AuthStatus = 'loading' | 'signed-in' | 'signed-out' | 'expired';

export interface AuthSnapshot {
  status: AuthStatus;
  sub: string | null;
  expiresAt: number | null;
  /** The return state from the sign-in that just completed (consume once). */
  returnTo: ReturnState | null;
  /** Set when the callback or adapter load failed; the sign-in page shows it. */
  error: 'callback_failed' | 'load_failed' | null;
  /**
   * Set when the session ended by a sign-out, here or in another tab. RequireSession never
   * starts a new sign-in after one: here the sign-out redirect is already under way, and
   * another tab's sign-out is followed by a full load of /signin.
   */
  signedOut: 'this-tab' | 'other-tab' | null;
}

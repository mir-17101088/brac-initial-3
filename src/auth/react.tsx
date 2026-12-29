// React bindings for the auth session: one context, a snapshot hook and the RequireSession gate.
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { useOnline } from '../lib/shell/index.ts';
import type { Why } from './guest.ts';
import type { HeldRequest } from './held.ts';
import type { AuthSession } from './session.ts';
import type { AuthSnapshot } from './types.ts';

const AuthContext = createContext<AuthSession | null>(null);

export function AuthRoot({ auth, children }: { auth: AuthSession; children: ReactNode }) {
  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthSession {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth() outside <AuthRoot>');
  return auth;
}

export function useAuthState(): AuthSnapshot {
  const auth = useAuth();
  return useSyncExternalStore(auth.subscribe, auth.getSnapshot, auth.getSnapshot);
}

/**
 * For the SessionExpiredSheet (F8c/F9 draw it): whether the session has expired, and the one
 * action, which signs in again and comes back to the same place (draft and sheet included).
 */
export function useSessionExpired(): {
  expired: boolean;
  signInAgain: (extra?: { sheet?: string; draftId?: string }) => Promise<void>;
} {
  const auth = useAuth();
  const { status } = useAuthState();
  return {
    expired: status === 'expired',
    signInAgain: (extra) =>
      auth.login({
        returnTo: {
          path: window.location.pathname + window.location.search,
          scrollY: Math.round(window.scrollY),
          ...extra,
        },
      }),
  };
}

/**
 * For a button that needs an account: runs `then` at once for somebody signed in, and for a guest
 * after the sign-in sheet. Closing the sheet does nothing. `request` gives the call that `then` will
 * make, so that it is not lost when signing in loads the page again; null when it has files.
 */
export function useWithAccount(): (
  why: Why,
  then: () => void,
  request?: () => HeldRequest | null,
) => void {
  const auth = useAuth();
  return (why, then, request) => {
    if (!auth.guest || auth.getSnapshot().status !== 'signed-out') return then();
    void auth.gate.ask(why, request?.()).then((ok) => {
      if (ok) then();
    });
  };
}

/**
 * Wraps every route except /signin and /auth/callback (§4). Signed out: starts the sign-in
 * redirect once, back to this path, unless the session ended by a sign-out (here or in another
 * tab) or failed to load. Expired: still renders (read-only mode; the SessionExpiredSheet and
 * Locked actions take over).
 */
export function RequireSession({
  children,
  fallback = null,
  path,
}: {
  children: ReactNode;
  fallback?: ReactNode;
  /** The path to come back to; default location.pathname + search. */
  path?: string;
}) {
  const auth = useAuth();
  const { status, error, signedOut } = useAuthState();
  const online = useOnline();
  const started = useRef(false);

  useEffect(() => {
    // Without a line the redirect would end on the browser's own error page.
    if (!online || started.current) return;
    if (auth.guest || status !== 'signed-out' || error || signedOut) return;
    started.current = true;
    const p = path ?? window.location.pathname + window.location.search;
    void auth.login({ returnTo: { path: p, scrollY: Math.round(window.scrollY) } });
  }, [auth, online, status, error, signedOut, path]);

  const open = status === 'signed-in' || status === 'expired';
  return open || (auth.guest && status === 'signed-out') ? children : fallback;
}

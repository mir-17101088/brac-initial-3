// The session controller: one per app. It loads the adapter lazily, keeps a snapshot for React
// (useSyncExternalStore), implements the ApiClient's ApiAuth, shares sign-out across tabs and
// tells the app shell when local data must be purged (§4, §5).
import type { ApiAuth, ApiClient } from '../api/index.ts';
import { closeMine, openMine } from '../lib/storage/mine.ts';
import { SIGNIN_PATH } from './config.ts';
import { createGate, type Gate } from './guest.ts';
import { forgetSubject, recordSubject, subFingerprint } from './storage.ts';
import type {
  AuthKind,
  AuthMethods,
  AuthProvider,
  AuthSnapshot,
  LoginOptions,
  ReturnState,
  Session,
} from './types.ts';

export type PurgeReason = 'sign-out' | 'user-changed';

export interface AuthSession {
  readonly kind: AuthKind;
  readonly methods: AuthMethods;
  /** Looking around without an account is allowed (VITE_GUEST=1). */
  readonly guest: boolean;
  /** Asks a guest to sign in at the moment an account is needed. */
  readonly gate: Gate;
  /** Gives the session the client it ends own accounts with; once, right after it is made. */
  connect(api: Pick<ApiClient, 'delete'>): void;
  /**
   * Own accounts: the server has just set the session cookies and GET /me said who it is. The app
   * switches over in place, without a page load. Purges first when another person used this phone.
   * As with every sign-in, what the person keeps on this phone comes back (lib/storage/mine.ts), and
   * signing out puts it aside again.
   */
  enter(userId: string): Promise<void>;
  /** Resolves once init() has settled (callback handled or session restored). */
  readonly ready: Promise<AuthSnapshot>;
  readonly getSnapshot: () => AuthSnapshot;
  readonly subscribe: (cb: () => void) => () => void;
  /** Pass to createApiClient({ auth }). */
  readonly apiAuth: ApiAuth;
  login(opts?: LoginOptions): Promise<void>;
  logout(): Promise<void>;
  /** Clears the one-shot returnTo after the callback page has used it. */
  consumeReturnTo(): ReturnState | null;
  /** Fires once per expiry (the SessionExpiredSheet listens). */
  onExpired(cb: () => void): () => void;
  /** Wipe caches, outbox and drafts (F9 registers the purge; §5). Awaited before navigation. */
  onPurge(cb: (reason: PurgeReason) => void | Promise<void>): () => void;
  /**
   * The user id from GET /me. The cookie (BFF) adapter can't see `sub`, so without this a
   * different user signing in on a shared device would find the previous user's caches, outbox
   * and drafts (§4 step 6). Resolves after a "user-changed" purge when the user changed; F9
   * awaits it before rendering user data. A no-op when the adapter already reported a `sub`.
   */
  identify(userId: string): Promise<void>;
  /** The loaded adapter, for adapter-specific dev tools (mock persona picker). */
  provider(): Promise<AuthProvider>;
}

export interface AuthSessionDeps {
  kind: AuthKind;
  load: () => Promise<AuthProvider>;
  guest?: boolean;
  methods?: AuthMethods;
  /** Default: a BroadcastChannel named "bd.auth" when available. */
  channel?: Pick<BroadcastChannel, 'postMessage' | 'close'> & {
    onmessage: ((ev: MessageEvent) => void) | null;
  };
  /**
   * Full-page navigation that replaces the history entry. Used after a sign-out in another
   * tab (a fresh /signin also drops the previous user's in-memory state) and when logout()
   * can't reach the adapter. Default: location.replace.
   */
  navigate?: (path: string) => void;
}

const INITIAL: AuthSnapshot = {
  status: 'loading',
  sub: null,
  expiresAt: null,
  returnTo: null,
  error: null,
  signedOut: null,
};

const SIGNED_OUT = { status: 'signed-out', sub: null, expiresAt: null, returnTo: null } as const;

function defaultChannel(): AuthSessionDeps['channel'] {
  try {
    return typeof BroadcastChannel === 'function' ? new BroadcastChannel('bd.auth') : undefined;
  } catch {
    return undefined;
  }
}

export function createAuthSession(deps: AuthSessionDeps): AuthSession {
  let snapshot: AuthSnapshot = INITIAL;
  const listeners = new Set<() => void>();
  const expiredListeners = new Set<() => void>();
  const purgeListeners = new Set<(reason: PurgeReason) => void | Promise<void>>();
  let renewing: Promise<boolean> | null = null;
  let api: Pick<ApiClient, 'delete'> | null = null;
  const methods = deps.methods ?? { password: false, sso: true };
  const cookies = deps.kind !== 'oidc';
  const gate = createGate();

  const set = (patch: Partial<AuthSnapshot>) => {
    snapshot = { ...snapshot, ...patch };
    listeners.forEach((cb) => cb());
  };

  const purge = async (reason: PurgeReason) => {
    for (const cb of purgeListeners) {
      try {
        await cb(reason);
      } catch {
        // One failing store must not block sign-out.
      }
    }
  };

  /** Known who it is: what another person loaded goes, and their own things on this phone open. */
  const settle = async (sub: string) => {
    if (recordSubject(sub)) await purge('user-changed');
    openMine(subFingerprint(sub));
  };

  const fromSession = (s: Session): Partial<AuthSnapshot> => ({
    status: 'signed-in',
    sub: s.sub,
    expiresAt: s.expiresAt,
    error: null,
    signedOut: null,
  });
  const navigate = deps.navigate ?? ((path: string) => window.location.replace(path));

  const expire = () => {
    if (snapshot.status !== 'signed-in') return; // once per expiry
    set({ status: 'expired' });
    expiredListeners.forEach((cb) => cb());
  };

  let providerPromise: Promise<AuthProvider> | null = null;
  const provider = () => (providerPromise ??= deps.load());

  const ready = (async (): Promise<AuthSnapshot> => {
    let p: AuthProvider;
    try {
      p = await provider();
    } catch {
      set({ status: 'signed-out', error: 'load_failed' });
      return snapshot;
    }
    p.onSessionExpired(expire);
    try {
      const s = await p.init();
      if (!s) {
        set({ status: 'signed-out' });
      } else {
        if (s.sub) await settle(s.sub);
        set({ ...fromSession(s), returnTo: s.returnTo ?? null });
      }
    } catch {
      set({ status: 'signed-out', error: 'callback_failed' });
    }
    return snapshot;
  })();

  const channel = deps.channel ?? defaultChannel();
  if (channel) {
    channel.onmessage = (ev: MessageEvent) => {
      if (ev.data !== 'signout') return;
      void (async () => {
        await ready; // a tab still restoring its session must not be signed back in after this
        const hadSession = snapshot.status === 'signed-in' || snapshot.status === 'expired';
        try {
          const p = await provider();
          await p.clearLocal();
        } catch {
          // No adapter, nothing local to drop; the purge below still runs.
        }
        await purge('sign-out');
        gate.drop();
        closeMine();
        set({ ...SIGNED_OUT, signedOut: 'other-tab' });
        // Not a new sign-in redirect: the IdP may not have ended its session yet, so a
        // redirect now could sign this tab straight back in.
        if (hadSession) navigate(SIGNIN_PATH);
      })();
    };
  }

  const renew = (): Promise<boolean> => {
    renewing ??= (async () => {
      try {
        const p = await provider();
        const s = await p.renew();
        if (!s) return false;
        set(fromSession(s));
        return true;
      } catch {
        return false;
      } finally {
        renewing = null;
      }
    })();
    return renewing;
  };

  const apiAuth: ApiAuth = {
    credentials: cookies ? 'include' : 'same-origin',
    async getAccessToken() {
      await ready;
      if (snapshot.status !== 'signed-in') return null;
      const p = await provider();
      return p.getAccessToken();
    },
    renew,
    onSessionExpired: expire,
  };
  if (cookies) {
    // Synchronous on purpose (ApiAuth contract). The cookie adapter module is tiny and is
    // loaded before the first request is sent, because getAccessToken awaits it.
    let csrf: (() => string | null) | undefined;
    void provider().then(
      (p) => (csrf = p.getCsrfToken?.bind(p)),
      () => undefined, // load failure is reported through `ready`
    );
    apiAuth.getCsrfToken = () => csrf?.() ?? null;
  }

  return {
    kind: deps.kind,
    methods,
    guest: deps.guest ?? false,
    gate,
    ready,
    connect(client) {
      api = client;
    },
    async enter(userId) {
      await ready;
      const p = await provider();
      const s = await p.adopt?.();
      if (!s) throw new Error('The browser kept no session cookie');
      await settle(userId);
      set({ ...fromSession(s), sub: userId });
    },
    getSnapshot: () => snapshot,
    subscribe: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    apiAuth,
    async login(opts) {
      const p = await provider();
      await p.login(opts);
    },
    async logout() {
      try {
        channel?.postMessage('signout');
      } catch {
        // closed channel
      }
      // Own accounts: the server ends the session, only it can clear its cookie.
      if (methods.password) await api?.delete('/account/session').catch(() => undefined);
      // Purge first, even when the adapter can't load: local data must go on a shared device.
      await purge('sign-out');
      gate.drop();
      forgetSubject();
      closeMine();
      set({ ...SIGNED_OUT, signedOut: 'this-tab' });
      let p: AuthProvider;
      try {
        p = await provider();
      } catch {
        navigate(SIGNIN_PATH);
        return;
      }
      await p.logout();
    },
    consumeReturnTo() {
      const r = snapshot.returnTo;
      if (r) snapshot = { ...snapshot, returnTo: null }; // no notify: nothing renders from it
      return r;
    },
    onExpired(cb) {
      expiredListeners.add(cb);
      return () => expiredListeners.delete(cb);
    },
    onPurge(cb) {
      purgeListeners.add(cb);
      return () => purgeListeners.delete(cb);
    },
    async identify(userId) {
      await ready;
      if (snapshot.status !== 'signed-in' || snapshot.sub !== null || !userId) return;
      await settle(userId);
    },
    provider,
  };
}

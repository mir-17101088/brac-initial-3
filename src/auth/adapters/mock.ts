// Mock adapter (ARCHITECTURE §4) for dev, e2e and the BRAC demo. It walks the same redirect
// path as OIDC (login -> /auth/callback -> init) so the callback page and return state are
// exercised without an IdP. Only bundled when VITE_AUTH_ADAPTER=mock (see ../index.ts).
import { CALLBACK_PATH, SIGNIN_PATH } from '../config.ts';
import { readItem, removeItem, saveReturnState, takeReturnState, writeItem } from '../storage.ts';
import type { AuthProvider, LoginOptions, Session } from '../types.ts';
import { browser as defaultBrowser, currentPath, readCookie, type BrowserDeps } from './browser.ts';
import { isPersonaId, mockToken, type PersonaId } from './personas.ts';

const KEY = 'bd.mock.session';
/** Default token lifetime. Short enough that a demo shows a renew, long enough to not annoy. */
export const MOCK_TTL_MS = 60 * 60 * 1000;

interface Stored {
  persona: PersonaId;
  exp: number;
  /** Set by expireNow(): renew fails, so the session-expired flow runs. */
  revoked?: boolean;
}

export interface MockAuthProvider extends AuthProvider {
  readonly kind: 'mock';
  /** Dev tool: expire the token now. renewable=false makes the renew fail too. */
  expireNow(opts?: { renewable?: boolean }): void;
  persona(): PersonaId | null;
}

export interface MockDeps {
  browser?: BrowserDeps;
  ttlMs?: number;
  guest?: boolean;
}

function read(): Stored | null {
  const raw = readItem('session', KEY);
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Stored>;
    if (!isPersonaId(v.persona) || typeof v.exp !== 'number') return null;
    return v.revoked
      ? { persona: v.persona, exp: v.exp, revoked: true }
      : { persona: v.persona, exp: v.exp };
  } catch {
    return null;
  }
}

export function createMockAdapter(deps: MockDeps = {}): MockAuthProvider {
  const b = deps.browser ?? defaultBrowser;
  const ttl = deps.ttlMs ?? MOCK_TTL_MS;
  const expiredCbs = new Set<() => void>();
  let cancelTimer: (() => void) | null = null;

  // The mock server also has own accounts (mocks/handlers/account.ts) with a cookie session.
  const csrf = () => readCookie(b.cookie(), 'XSRF-TOKEN');
  const own = (): Session | null => (csrf() ? { sub: null, expiresAt: null } : null);

  const toSession = (s: Stored): Session => ({ sub: `mock:${s.persona}`, expiresAt: s.exp });
  const fireExpired = () => expiredCbs.forEach((cb) => cb());
  const live = (s: Stored | null): s is Stored => !!s && !s.revoked && s.exp > b.now();

  const schedule = (s: Stored) => {
    cancelTimer?.();
    cancelTimer = b.setTimer(() => {
      cancelTimer = null;
      // Like OIDC: try one renew at expiry, and only then report the session as expired.
      void renew().then((r) => {
        if (!r) fireExpired();
      });
    }, s.exp - b.now());
  };

  const save = (s: Stored) => {
    writeItem('session', KEY, JSON.stringify(s));
    schedule(s);
  };

  const renew = (): Promise<Session | null> => {
    const s = read();
    if (!s || s.revoked) return Promise.resolve(null);
    const next: Stored = { persona: s.persona, exp: b.now() + ttl };
    save(next);
    return Promise.resolve(toSession(next));
  };

  const clear = () => {
    cancelTimer?.();
    cancelTimer = null;
    removeItem('session', KEY);
  };

  return {
    kind: 'mock',
    credentials: 'include',
    getCsrfToken: csrf,
    adopt() {
      clear();
      return Promise.resolve(own());
    },

    init() {
      const l = b.location();
      if (l.pathname === CALLBACK_PATH) {
        const persona = new URLSearchParams(l.search).get('persona');
        if (!isPersonaId(persona)) return Promise.reject(new Error('mock callback: bad persona'));
        const s: Stored = { persona, exp: b.now() + ttl };
        save(s);
        const returnTo = takeReturnState();
        return Promise.resolve(returnTo ? { ...toSession(s), returnTo } : toSession(s));
      }
      const s = read();
      if (!live(s)) {
        clear();
        return Promise.resolve(own());
      }
      schedule(s);
      return Promise.resolve(toSession(s));
    },

    login(opts?: LoginOptions) {
      const persona: PersonaId = isPersonaId(opts?.persona) ? opts.persona : 'staff';
      saveReturnState(opts?.returnTo ?? { path: currentPath(b), scrollY: 0 });
      b.assign(`${CALLBACK_PATH}?persona=${persona}`);
      return Promise.resolve();
    },

    logout() {
      clear();
      b.assign(deps.guest ? '/' : SIGNIN_PATH);
      return Promise.resolve();
    },

    getAccessToken() {
      const s = read();
      return Promise.resolve(live(s) ? mockToken(s.persona) : null);
    },

    renew,

    onSessionExpired(cb) {
      expiredCbs.add(cb);
      return () => expiredCbs.delete(cb);
    },

    clearLocal() {
      clear();
      return Promise.resolve();
    },

    expireNow(opts) {
      const s = read();
      if (!s) return;
      cancelTimer?.();
      cancelTimer = null;
      const next: Stored = { persona: s.persona, exp: b.now() - 1 };
      // Renewable: the next request gets a 401, renews silently and replays.
      // Not renewable: the renew fails too, so the session-expired flow runs now.
      if (opts?.renewable === false) next.revoked = true;
      writeItem('session', KEY, JSON.stringify(next));
      if (next.revoked) fireExpired();
    },

    persona() {
      return read()?.persona ?? null;
    },
  };
}

export default createMockAdapter;

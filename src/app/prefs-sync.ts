// Device preferences ⇄ account (GET /me prefs, PATCH /me/prefs; DESIGN-SPEC §10.1, ARCH §7).
// The contract has no `theme_at`, so "newer wins" is approximated with a local queue: a change
// made on this device is queued (localStorage, survives reloads and offline) until PATCH
// succeeds, and while queued it beats the server's value. Otherwise the server's value wins
// when /me loads (the account follows the user across devices).
import type { ApiClient } from '../api/client.ts';
import { isApiError } from '../api/errors.ts';
import type { Prefs, PrefsUpdate } from '../api/types.ts';
import { getLang, setLang, subscribeLang, type Lang } from '../i18n/index.ts';
import {
  clearDataSaverOverride,
  getDataSaver,
  getThemePref,
  setDataSaver,
  setTheme,
  subscribeDataSaver,
  subscribeTheme,
  type ThemePref,
} from '../lib/prefs/index.ts';

export const PENDING_PREFS_KEY = 'bd.prefs.pending';

interface Synced {
  lang: Lang;
  theme: ThemePref;
  data_saver: boolean;
}
type SyncedKey = keyof Synced;
const KEYS: readonly SyncedKey[] = ['lang', 'theme', 'data_saver'];
type Pending = Partial<Synced>;

function readPending(): Pending {
  try {
    const raw: unknown = JSON.parse(globalThis.localStorage.getItem(PENDING_PREFS_KEY) ?? '{}');
    if (!raw || typeof raw !== 'object') return {};
    const out: Pending = {};
    const r = raw as Record<string, unknown>;
    if (r.lang === 'bn' || r.lang === 'en') out.lang = r.lang;
    if (r.theme === 'system' || r.theme === 'light' || r.theme === 'dark') out.theme = r.theme;
    if (typeof r.data_saver === 'boolean') out.data_saver = r.data_saver;
    return out;
  } catch {
    return {};
  }
}

function writePending(p: Pending): void {
  try {
    if (Object.keys(p).length)
      globalThis.localStorage.setItem(PENDING_PREFS_KEY, JSON.stringify(p));
    else globalThis.localStorage.removeItem(PENDING_PREFS_KEY);
  } catch {
    // Not persisted: still sent this visit.
  }
}

function local(): Synced {
  return { lang: getLang(), theme: getThemePref(), data_saver: getDataSaver() };
}

export interface PrefsSync {
  /** /me loaded (signed in): adopt the server's prefs for keys not changed here, then flush. */
  setServer(prefs: Prefs): void;
  /** Signed out or another user: stop sending and forget the queue. */
  reset(): void;
  /** Send the queue now (also runs on `online` and after each local change). */
  flush(): Promise<void>;
  stop(): void;
}

export interface PrefsSyncDeps {
  api: ApiClient;
  /** PATCH answered with the full prefs (update the cached /me). */
  onSynced?: (prefs: Prefs) => void;
}

export function createPrefsSync({ api, onSynced }: PrefsSyncDeps): PrefsSync {
  let server: Synced | null = null;
  let pending = readPending();
  let last = local();
  let flushing: Promise<void> | null = null;
  let again = false;

  const onLocalChange = () => {
    const cur = local();
    let changed = false;
    for (const k of KEYS) {
      if (cur[k] === last[k]) continue;
      changed = true;
      if (server && server[k] === cur[k]) delete pending[k];
      else (pending as Record<SyncedKey, unknown>)[k] = cur[k];
    }
    last = cur;
    if (!changed) return;
    writePending(pending);
    void flush();
  };

  async function send(): Promise<void> {
    const body: PrefsUpdate = { ...pending };
    if (!server || Object.keys(body).length === 0) return;
    try {
      const prefs = await api.patch('/me/prefs', { body });
      server = { lang: prefs.lang, theme: prefs.theme, data_saver: prefs.data_saver };
      for (const k of KEYS) if (k in body && pending[k] === body[k]) delete pending[k];
      writePending(pending);
      onSynced?.(prefs);
    } catch (e) {
      // Offline, timeouts, 5xx, 429: keep the queue for the next `online` or change.
      if (isApiError(e) && (e.retryable || e.status === 0 || e.status === 401)) return;
      // Rejected (400/403/422): the account won't take it; stop resending.
      for (const k of KEYS) if (k in body && pending[k] === body[k]) delete pending[k];
      writePending(pending);
    }
  }

  function flush(): Promise<void> {
    if (flushing) {
      again = true;
      return flushing;
    }
    flushing = send().finally(() => {
      flushing = null;
      if (again) {
        again = false;
        void flush();
      }
    });
    return flushing;
  }

  const unsubs = [
    subscribeLang(onLocalChange),
    subscribeTheme(onLocalChange),
    subscribeDataSaver(onLocalChange),
  ];
  const onOnline = () => void flush();
  window.addEventListener('online', onOnline);

  return {
    setServer(prefs) {
      server = { lang: prefs.lang, theme: prefs.theme, data_saver: prefs.data_saver };
      // Keys queued here win; the rest follow the account. Apply without queueing.
      // 'system' is what a new account has: nobody chose it, so the app keeps its own default.
      if (!('theme' in pending) && server.theme !== 'system' && server.theme !== getThemePref())
        setTheme(server.theme);
      if (!('data_saver' in pending) && server.data_saver !== getDataSaver()) {
        if (server.data_saver) setDataSaver(true);
        else clearDataSaverOverride();
      }
      if (!('lang' in pending) && server.lang !== getLang()) {
        // Async (the English strings may load); offline-uncached English stays Bangla.
        void setLang(server.lang).catch(() => undefined);
      }
      // A local value equal to the server's needs no PATCH.
      for (const k of KEYS) if (k in pending && pending[k] === server[k]) delete pending[k];
      writePending(pending);
      void flush();
    },
    reset() {
      server = null;
      pending = {};
      writePending(pending);
    },
    flush,
    stop() {
      unsubs.forEach((u) => u());
      window.removeEventListener('online', onOnline);
    },
  };
}

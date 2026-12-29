// Theme controller (DESIGN-SPEC §10.1). The boot script in index.html applies the stored
// preference before first paint; this keeps it live: setTheme() writes localStorage, updates
// `data-theme` + `data-theme-pref` and the meta theme-color, swaps without transitions for one
// frame, and follows the device while the preference is "system". The shell (F9) syncs it to
// PATCH /me/prefs; Profile (B11) and the menu call setTheme().
import { useSyncExternalStore } from 'react';

export type ThemePref = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'bd.theme';
/** Night is our choice; BRAC has not confirmed it. 'system' would follow the phone (also change index.html). */
export const DEFAULT_THEME: ThemePref = 'dark';
/** The colours of the sea on the map (--map-sea), so the browser's own bar joins the page. */
const META_COLOR: Record<ResolvedTheme, string> = { light: '#e9ecf1', dark: '#0d070d' };
const DARK_QUERY = '(prefers-color-scheme: dark)';

export function isThemePref(v: unknown): v is ThemePref {
  return v === 'system' || v === 'light' || v === 'dark';
}

interface Stored {
  p: ThemePref;
  at: number;
}

export function readStoredTheme(): Stored | null {
  try {
    const raw: unknown = JSON.parse(globalThis.localStorage.getItem(THEME_STORAGE_KEY) ?? 'null');
    if (raw && typeof raw === 'object' && isThemePref((raw as Stored).p)) {
      const at = Number((raw as Stored).at);
      return { p: (raw as Stored).p, at: Number.isFinite(at) ? at : 0 };
    }
  } catch {
    // Blocked storage or bad JSON: the default.
  }
  return null;
}

function writeStoredTheme(p: ThemePref, at: number): void {
  try {
    globalThis.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ p, at }));
  } catch {
    // Not persisted: the choice still applies for this visit.
  }
}

let pref: ThemePref = DEFAULT_THEME;
let resolved: ResolvedTheme = 'dark';
let mql: MediaQueryList | null = null;
const listeners = new Set<() => void>();

function systemDark(): boolean {
  return !!(typeof window !== 'undefined' && window.matchMedia?.(DARK_QUERY).matches);
}

function resolve(p: ThemePref): ResolvedTheme {
  return p === 'dark' || (p === 'system' && systemDark()) ? 'dark' : 'light';
}

function apply(next: ResolvedTheme, p: ThemePref): void {
  const root = globalThis.document?.documentElement;
  if (!root) return;
  const changed = root.getAttribute('data-theme') !== next;
  if (changed) root.classList.add('theme-swap');
  root.setAttribute('data-theme', next);
  root.setAttribute('data-theme-pref', p);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META_COLOR[next]);
  if (changed) {
    // One frame without transitions so hover/pressed transitions don't fire (§10.1).
    void root.offsetWidth;
    const done = () => root.classList.remove('theme-swap');
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(done);
    else done();
  }
}

function onSystemChange(): void {
  if (pref !== 'system') return;
  const next = resolve('system');
  if (next === resolved) return;
  resolved = next;
  apply(resolved, pref);
  listeners.forEach((fn) => fn());
}

function listenSystem(on: boolean): void {
  if (typeof window === 'undefined' || !window.matchMedia) return;
  if (on && !mql) {
    mql = window.matchMedia(DARK_QUERY);
    // addListener: Chrome 84 has addEventListener on MediaQueryList too, but some WebViews don't.
    if (typeof mql.addEventListener === 'function') mql.addEventListener('change', onSystemChange);
    else mql.addListener(onSystemChange);
  } else if (!on && mql) {
    if (typeof mql.removeEventListener === 'function')
      mql.removeEventListener('change', onSystemChange);
    else mql.removeListener(onSystemChange);
    mql = null;
  }
}

/** App start: adopt what the boot script applied and start following the device if needed. */
export function initTheme(): ThemePref {
  // `?theme=light` forces a theme for a demo and is remembered like a choice.
  const asked = new URLSearchParams(globalThis.location?.search ?? '').get('theme');
  if (asked === 'light' || asked === 'dark') writeStoredTheme(asked, Date.now());
  pref = readStoredTheme()?.p ?? DEFAULT_THEME;
  resolved = resolve(pref);
  apply(resolved, pref);
  listenSystem(pref === 'system');
  return pref;
}

export interface SetThemeOptions {
  /** Write localStorage (default true). */
  persist?: boolean;
  /** Timestamp to store (default now); the server sync passes its own. */
  at?: number;
}

/** Apply a preference at once (no reload, no animated transition). */
export function setTheme(next: ThemePref, opts: SetThemeOptions = {}): void {
  if (opts.persist !== false) writeStoredTheme(next, opts.at ?? Date.now());
  const changed = next !== pref;
  pref = next;
  resolved = resolve(next);
  apply(resolved, next);
  listenSystem(next === 'system');
  if (changed) listeners.forEach((fn) => fn());
}

export function getThemePref(): ThemePref {
  return pref;
}

export function getResolvedTheme(): ResolvedTheme {
  return resolved;
}

export function subscribeTheme(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The preference (system|light|dark), re-rendering on change. */
export function useThemePref(): ThemePref {
  return useSyncExternalStore(subscribeTheme, getThemePref, getThemePref);
}

/** The applied theme (light|dark), re-rendering when it or the device changes. */
export function useResolvedTheme(): ResolvedTheme {
  return useSyncExternalStore(subscribeTheme, getResolvedTheme, getResolvedTheme);
}

/** Tests only. */
export function resetThemeForTests(): void {
  listenSystem(false);
  pref = DEFAULT_THEME;
  resolved = 'dark';
  listeners.clear();
}

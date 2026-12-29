// Data saver ("ডেটা সাশ্রয়", DESIGN-SPEC §10.5): `html.lite` turns off motion, glass and
// below-hero photos. The boot script sets it before first paint from localStorage['bd.lite']
// ('1' on, '0' switched off by the user, absent = automatic) or the device signals (Save-Data,
// 2g, ≤1 GB memory, ≤2 cores). This keeps it live when the user flips the switch.
import { useSyncExternalStore } from 'react';

export const LITE_STORAGE_KEY = 'bd.lite';

type Stored = '1' | '0' | null;

function readStored(): Stored {
  try {
    const v = globalThis.localStorage.getItem(LITE_STORAGE_KEY);
    return v === '1' || v === '0' ? v : null;
  } catch {
    return null;
  }
}

function writeStored(v: Stored): void {
  try {
    if (v === null) globalThis.localStorage.removeItem(LITE_STORAGE_KEY);
    else globalThis.localStorage.setItem(LITE_STORAGE_KEY, v);
  } catch {
    // Not persisted: still applies for this visit.
  }
}

interface NetInfo {
  saveData?: boolean;
  effectiveType?: string;
}
interface Nav {
  connection?: NetInfo;
  deviceMemory?: number;
  hardwareConcurrency?: number;
}

/** The device signals alone (the same test as the boot script). */
export function autoLite(nav: Nav | undefined = globalThis.navigator): boolean {
  if (!nav) return false;
  const c = nav.connection ?? {};
  return (
    c.saveData === true ||
    c.effectiveType === 'slow-2g' ||
    c.effectiveType === '2g' ||
    (!!nav.deviceMemory && nav.deviceMemory <= 1) ||
    (!!nav.hardwareConcurrency && nav.hardwareConcurrency <= 2)
  );
}

/** Nothing may be fetched ahead: a slow or metered line, or the person's own switch. */
export function savesData(nav: Nav | undefined = globalThis.navigator): boolean {
  const c = nav?.connection ?? {};
  return readStored() === '1' || c.saveData === true || /2g/.test(c.effectiveType ?? '');
}

function glassOk(nav: Nav | undefined = globalThis.navigator): boolean {
  const css = globalThis.CSS;
  return (
    !!nav &&
    (nav.deviceMemory ?? 0) >= 4 &&
    (nav.hardwareConcurrency ?? 0) >= 4 &&
    !!css?.supports &&
    (css.supports('backdrop-filter', 'blur(1px)') ||
      css.supports('-webkit-backdrop-filter', 'blur(1px)'))
  );
}

function effective(stored: Stored): boolean {
  return stored === '1' || (stored !== '0' && autoLite());
}

let on = false;
const listeners = new Set<() => void>();

function apply(lite: boolean): void {
  const root = globalThis.document?.documentElement;
  if (!root) return;
  root.classList.toggle('lite', lite);
  root.classList.toggle('glass', !lite && glassOk());
}

/** App start: read what the boot script decided. */
export function initLite(): boolean {
  on = effective(readStored());
  apply(on);
  return on;
}

export function getDataSaver(): boolean {
  return on;
}

export interface SetDataSaverOptions {
  persist?: boolean;
}

/**
 * The user's switch (or the account preference). Off on a device that is Lite by itself stores
 * '0', so the choice sticks; off elsewhere goes back to automatic.
 */
export function setDataSaver(next: boolean, opts: SetDataSaverOptions = {}): void {
  if (opts.persist !== false) writeStored(next ? '1' : autoLite() ? '0' : null);
  const changed = next !== on;
  on = next;
  apply(on);
  if (changed) listeners.forEach((fn) => fn());
}

/** The account says "off": drop a stored '1' (back to automatic), keep a user's '0'. */
export function clearDataSaverOverride(): void {
  if (readStored() !== '1') return;
  writeStored(null);
  const next = effective(null);
  if (next !== on) {
    on = next;
    apply(on);
    listeners.forEach((fn) => fn());
  }
}

export function subscribeDataSaver(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useDataSaver(): boolean {
  return useSyncExternalStore(subscribeDataSaver, getDataSaver, getDataSaver);
}

/** Tests only. */
export function resetDataSaverForTests(): void {
  on = false;
  listeners.clear();
}

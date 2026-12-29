import { useSyncExternalStore } from 'react';
import type { Lang } from '../lib/format/index.ts';

/** The UI language store (ARCHITECTURE §7): Bangla by default, persisted in localStorage. */
export const DEFAULT_LANG: Lang = 'bn';
export const LANG_STORAGE_KEY = 'brac-directory.lang';

let current: Lang = DEFAULT_LANG;
const listeners = new Set<() => void>();

export function isLang(v: unknown): v is Lang {
  return v === 'bn' || v === 'en';
}

/** The active UI language: its strings are loaded. Change it with setLang/toggleLang. */
export function getLang(): Lang {
  return current;
}

export function subscribeLang(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Re-render subscribers, e.g. once a late feature's English strings arrive. */
export function notifyLang(): void {
  listeners.forEach((fn) => fn());
}

// Reading `localStorage` itself throws when site data is blocked, so every touch is guarded.
// A failure only costs persistence: the language still switches for this visit.
export function readStoredLang(): Lang {
  try {
    const v = globalThis.localStorage.getItem(LANG_STORAGE_KEY);
    return isLang(v) ? v : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;
  }
}

function storeLang(lang: Lang): void {
  try {
    globalThis.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Not persisted; nothing else depends on it.
  }
}

/** `<html lang>` follows the UI language. */
export function applyHtmlLang(
  lang: Lang,
  root: HTMLElement | undefined = globalThis.document?.documentElement,
): void {
  if (root) root.lang = lang;
}

/** Internal: makes `lang` active. `persist: false` keeps the stored preference. */
export function commitLang(lang: Lang, persist = true): void {
  if (persist) storeLang(lang);
  applyHtmlLang(lang);
  if (lang === current) return;
  current = lang;
  notifyLang();
}

/**
 * The `lang` attribute for text in `textLang` shown in a `uiLang` page: set only when they
 * differ, so `<span lang={langAttr('en', ui)}>BCUP</span>` marks Latin fragments in the
 * Bangla UI and stays clean in English.
 */
export function langAttr(textLang: Lang, uiLang: Lang): Lang | undefined {
  return textLang === uiLang ? undefined : textLang;
}

/** The UI language, re-rendering on change. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribeLang, getLang, getLang);
}

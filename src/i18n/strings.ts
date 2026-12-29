import { createElement, Fragment, type ReactNode } from 'react';
import { formatNumber, type Lang } from '../lib/format/index.ts';
import { commitLang, DEFAULT_LANG, getLang, notifyLang, readStoredLang } from './lang.ts';

/** A feature dictionary: `screen.element[.state]` -> text with `{name}` placeholders. */
export type Dict = Readonly<Record<string, string>>;

/** English must cover every Bangla key (ARCHITECTURE §7), so a missing one fails tsc. */
export type EnDict<D extends Dict> = Readonly<Record<keyof D, string>>;

type Names<S extends string> = S extends `${string}{${infer K}}${infer R}` ? K | Names<R> : never;

/** Placeholder values for one template: none, or exactly its `{names}`. */
export type VarsArg<S extends string, V> = string extends S
  ? [vars?: Readonly<Record<string, V>>]
  : [Names<S>] extends [never]
    ? []
    : [vars: Readonly<Record<Names<S>, V>>];

export interface Translator<D extends Dict> {
  /** Text in the UI language. Number values are formatted for it ("{n}টি শাখা" -> "৩৫টি শাখা"). */
  <K extends keyof D & string>(key: K, ...vars: VarsArg<D[K], string | number>): string;
  /** The same, with React-node slots, e.g. a `<span lang="en">` fragment. */
  rich<K extends keyof D & string>(key: K, ...vars: VarsArg<D[K], ReactNode>): ReactNode;
  /** The feature namespace; full keys are `${ns}.${key}`. */
  readonly ns: string;
}

interface Entry {
  bn: Dict;
  en: Dict | undefined;
  loadEn: () => Promise<Dict>;
  pending: Promise<void> | undefined;
}

const registry = new Map<string, Entry>();
const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const SLOT = /\{(\w+)\}/; // split() with a capture group: odd parts are names

function loadEntry(e: Entry): Promise<void> {
  if (e.en) return Promise.resolve();
  if (!e.pending) {
    e.pending = e.loadEn().then(
      (en) => {
        e.en = en;
      },
      (err: unknown) => {
        e.pending = undefined; // let the next toggle retry
        throw err;
      },
    );
  }
  return e.pending;
}

/** Loads every registered dictionary for `lang`. Bangla is bundled, so only English waits. */
export function loadStrings(lang: Lang): Promise<void> {
  if (lang === 'bn') return Promise.resolve();
  return Promise.all(Array.from(registry.values(), loadEntry)).then(() => undefined);
}

function fill<V>(
  template: string,
  vars: Readonly<Record<string, V>> | undefined,
  lang: Lang,
): Array<string | V> {
  if (!vars) return [template];
  return template.split(SLOT).map((part, i) => {
    if (i % 2 === 0) return part;
    if (!hasOwn(vars, part)) return `{${part}}`; // left visible so review catches it
    const v = vars[part] as V;
    return typeof v === 'number' ? formatNumber(v, lang) : v;
  });
}

/**
 * Registers a feature's strings under `ns` and returns its typed t(). Bangla is bundled;
 * English loads on the first switch to it (or at once if English is already active).
 *
 *   // features/districts/strings.ts
 *   export const t = defineStrings('district', bn, () =>
 *     import('./strings.en.ts').then((m) => m.en));
 *   t('hero.branchCount', { n: 35 }) // "৩৫টি শাখা"
 *
 * Declare `bn` `as const` so placeholders are type-checked.
 */
export function defineStrings<const D extends Dict>(
  ns: string,
  bn: D,
  loadEn: () => Promise<EnDict<D>>,
): Translator<D> {
  const entry: Entry = { bn, en: undefined, loadEn, pending: undefined };
  registry.set(ns, entry);
  // A feature chunk that arrives while English is on: re-render once its English is in.
  // Until then (or if it fails) its Bangla shows rather than nothing.
  if (getLang() === 'en') void loadEntry(entry).then(notifyLang, () => undefined);

  const template = (key: string, lang: Lang): string => {
    const en = lang === 'en' ? entry.en : undefined;
    return en && hasOwn(en, key) ? (en[key] ?? '') : (bn[key] ?? key);
  };
  const t = (key: string, vars?: Readonly<Record<string, string | number>>): string => {
    const lang = getLang();
    return fill(template(key, lang), vars, lang).join('');
  };
  const rich = (key: string, vars?: Readonly<Record<string, ReactNode>>): ReactNode => {
    const lang = getLang();
    return createElement(Fragment, null, ...fill(template(key, lang), vars, lang));
  };
  // The string-keyed implementation fits the typed signatures.
  return Object.assign(t, { rich, ns });
}

let switchSeq = 0;

/**
 * Switches the UI language once its strings are loaded, persists it and sets `<html lang>`.
 * Rejects (and stays put) if the English chunk can't load, e.g. offline and uncached.
 * When calls overlap, the last one wins.
 */
export async function setLang(next: Lang): Promise<void> {
  const mine = ++switchSeq;
  await loadStrings(next);
  if (mine === switchSeq) commitLang(next);
}

export function toggleLang(): Promise<void> {
  return setLang(getLang() === 'bn' ? 'en' : 'bn');
}

/**
 * App start: restores the stored language. If English can't load, it opens in Bangla for
 * this visit and keeps the stored preference for the next.
 */
export async function initLang(): Promise<Lang> {
  const stored = readStoredLang();
  try {
    await setLang(stored);
  } catch {
    commitLang(DEFAULT_LANG, false);
  }
  return getLang();
}

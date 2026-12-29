// What the open page tells the app frame: a tiny store outside React's tree, so that a page can
// set it from anywhere. The latest mounted page wins; unmounting clears only its own values.
import { useEffect } from 'react';

export interface PageChrome {
  /** Header and document title (default: the route handle's `title`). */
  title?: string | undefined;
  /** Where the back arrow goes when the page was opened directly (default: the handle's `up`). */
  up?: string | undefined;
  /** False while a page puts its own bar in place of the five places (the 60-second game). */
  bar?: boolean | undefined;
  /** The page's own h1 is on screen, so the header doesn't repeat it. */
  titleSeen?: boolean | undefined;
}

const EMPTY: PageChrome = Object.freeze({});
let current: PageChrome = EMPTY;
let owner: symbol | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((fn) => fn());

export function getPageChrome(): PageChrome {
  return current;
}

export function subscribePageChrome(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Sets the page's values and returns a function that clears them again. */
export function setPageChrome(chrome: PageChrome, token: symbol = Symbol('chrome')): () => void {
  current = { ...chrome, titleSeen: chrome.titleSeen ?? current.titleSeen };
  owner = token;
  emit();
  return () => {
    if (owner !== token) return;
    current = { titleSeen: current.titleSeen };
    owner = null;
    emit();
  };
}

/** Called by ui/kit/Title as the page's h1 comes and goes. */
export function setTitleSeen(seen: boolean): void {
  if (!!current.titleSeen === seen) return;
  current = { ...current, titleSeen: seen };
  emit();
}

/** Tell the app frame about this page. */
export function usePageChrome({ title, up, bar }: PageChrome): void {
  useEffect(() => setPageChrome({ title, up, bar }), [title, up, bar]);
}

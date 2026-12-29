// What a person leaves on this phone: notes, recent pages, best scores, unfinished texts. One phone
// often serves several people, so everything lies in a drawer that belongs to one account, told apart
// by a fingerprint of its id. Somebody without an account has a drawer too (the plain key). What lies
// there when they sign in moves into their own, so the next guest finds it empty.
// src/auth/session.ts opens and closes the drawers; photos follow the same rule (photos.ts).
import { useMemo, useSyncExternalStore } from 'react';

type Texts = Record<string, string>;
type Scores = Record<string, number>;

/** What is kept, and how a guest's joins what the account already has. */
const KEPT = {
  /** Two notes about one district stand under each other. */
  'bd.notes': (mine: Texts, guest: Texts): Texts => {
    const all = { ...mine };
    for (const [id, text] of Object.entries(guest))
      all[id] = all[id] && all[id] !== text ? `${all[id]}\n${text}` : text;
    return all;
  },
  'bd.recent': (mine: { to: string }[], guest: { to: string }[]) =>
    [...guest, ...mine.filter((m) => !guest.some((g) => g.to === m.to))].slice(0, 4),
  /** The better one: more districts and right answers, fewer kilometres off. */
  'bd.game.best': (mine: Scores, guest: Scores): Scores => {
    const all = { ...mine };
    for (const [game, n] of Object.entries(guest)) {
      const old = all[game];
      all[game] = old === undefined ? n : game === 'far' ? Math.min(old, n) : Math.max(old, n);
    }
    return all;
  },
  'bd.draft.contribute': (mine: object, guest: { text?: string }) => (guest.text ? guest : mine),
  /** One draft per district; what was written just now wins. */
  'bd.draft.story': (mine: object, guest: object) => ({ ...mine, ...guest }),
} as const;
export type MineKey = keyof typeof KEPT;
const KEYS = Object.keys(KEPT) as MineKey[];

/** Set while a guest's photos lie in IndexedDB, so that signing in only opens it when it has to. */
const GUEST_PHOTOS = 'bd.photos.guest';

/** Whose drawer is open; '' for a guest. */
let owner = '';
export const mineOwner = (): string => owner;
const nameOf = (key: string, who: string) => (who ? `${key}@${who}` : key);

/** Where the browser refuses storage (private mode, a full phone): for as long as the page lives. */
const memory = new Map<string, string>();
function get(name: string): string | null {
  const held = memory.get(name);
  if (held !== undefined) return held;
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}
function put(name: string, text: string | null): void {
  memory.delete(name);
  try {
    if (text === null) localStorage.removeItem(name);
    else localStorage.setItem(name, text);
  } catch {
    if (text !== null) memory.set(name, text);
  }
}
function parse(text: string | null): unknown {
  try {
    return JSON.parse(text ?? 'null') as unknown;
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();
/** Something was written or deleted, or another account has taken over. */
export function onMine(changed: () => void): () => void {
  listeners.add(changed);
  return () => {
    listeners.delete(changed);
  };
}
export const tellMine = (): void => listeners.forEach((f) => f());

/** What the open drawer holds; null when there is nothing, or nothing readable. */
export const readMine = (key: MineKey): unknown => parse(get(nameOf(key, owner)));

/** An empty object or list leaves nothing behind. */
export function writeMine(key: MineKey, value: object): void {
  put(nameOf(key, owner), Object.keys(value).length ? JSON.stringify(value) : null);
  tellMine();
}

/** readMine() for a page: follows every change, and another account taking over. */
export function useMine(key: MineKey): unknown {
  const text = useSyncExternalStore(onMine, () => get(nameOf(key, owner)));
  return useMemo(() => parse(text), [text]);
}

/** Somebody has signed in: their drawer opens, and what they did as a guest goes into it. */
export function openMine(who: string): void {
  if (!who || who === owner) return;
  owner = who;
  for (const key of KEYS) {
    const guest = parse(get(key));
    if (guest && typeof guest === 'object') {
      const mine = readMine(key);
      const join = KEPT[key] as (a: unknown, b: unknown) => unknown;
      let all: unknown = mine ?? guest;
      try {
        if (mine) all = join(mine, guest);
      } catch {
        // A shape from an older version: the account keeps its own.
      }
      put(nameOf(key, who), JSON.stringify(all));
    }
    put(key, null);
  }
  if (guestHasPhotos())
    void import('./photos.ts').then((m) => m.adoptPhotos()).catch(() => undefined);
  tellMine();
}

/** Signed out: the drawer closes and stays where it is until the same person comes back. */
export function closeMine(): void {
  if (!owner) return;
  owner = '';
  tellMine();
}

/** Deletes the texts and scores of the open drawer; photos: wipePhotos() in photos.ts. */
export function wipeMine(): void {
  KEYS.forEach((key) => put(nameOf(key, owner), null));
  tellMine();
}

export const guestHasPhotos = (): boolean => get(GUEST_PHOTOS) !== null;
export const noteGuestPhotos = (some: boolean): void => put(GUEST_PHOTOS, some ? '1' : null);

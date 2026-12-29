// Photos kept on this phone, in IndexedDB: those of my visits and those of an unfinished story or
// report. Each account has its own, as with everything in mine.ts, and can delete them.
import { createStore, delMany, getMany, keys, setMany, type UseStore } from 'idb-keyval';
import { guestHasPhotos, mineOwner, noteGuestPhotos, tellMine } from './mine.ts';
import { shrink } from './shrink.ts';

/** What the photos belong to: a visit or an unfinished text, with the district's id. */
export type PhotoPlace = `visit-${string}` | `story-${string}` | `report-${string}`;
export interface KeptPhoto {
  /** Unique, and in the order of adding. */
  id: string;
  blob: Blob;
  /** 0 for a file that is not a picture (a PDF in a report). */
  width: number;
  height: number;
  name: string;
}

let store: UseStore | undefined;
const db = () => (store ??= createStore('bd-photos', 'photos'));
/** Where IndexedDB is missing or full: for as long as the page lives. */
const memory = new Map<string, KeptPhoto>();

const drawer = (who: string, place = '') => `${who}/${place}`;

/** Only the names, in the order of adding: the pictures stay on the disk. */
async function names(start: string): Promise<string[]> {
  const held = Array.from(memory.keys());
  try {
    held.push(...(await keys<string>(db())));
  } catch {
    // No IndexedDB: what the page holds is all there is.
  }
  return held.filter((key) => key.startsWith(start)).sort();
}
async function find(start: string): Promise<[string, KeptPhoto][]> {
  const all = await names(start);
  const stored = all.filter((key) => !memory.has(key));
  const values = stored.length ? await getMany<KeptPhoto>(stored, db()) : [];
  return all.flatMap((key): [string, KeptPhoto][] => {
    const photo = memory.get(key) ?? values[stored.indexOf(key)];
    return photo ? [[key, photo]] : [];
  });
}
async function put(all: [string, KeptPhoto][]): Promise<void> {
  try {
    await setMany(all, db());
  } catch {
    all.forEach(([key, photo]) => memory.set(key, photo));
  }
}
async function drop(all: string[]): Promise<void> {
  all.forEach((key) => memory.delete(key));
  try {
    await delMany(all, db());
  } catch {
    // Nothing could be kept there in the first place.
  }
}

let moving: Promise<void> | undefined;
/** Photos taken before signing in go to the account; whoever reads waits for that. */
export function adoptPhotos(): Promise<void> {
  const who = mineOwner();
  if (!moving && who && guestHasPhotos())
    moving = (async () => {
      const guests = await find(drawer(''));
      await put(guests.map(([key, photo]) => [who + key, photo]));
      await drop(guests.map(([key]) => key));
      noteGuestPhotos(false);
      moving = undefined;
      tellMine();
    })();
  return moving ?? Promise.resolve();
}

export async function photosOf(place: PhotoPlace): Promise<KeptPhoto[]> {
  await adoptPhotos();
  return (await find(`${drawer(mineOwner(), place)}/`)).map(([, photo]) => photo);
}

let n = 0;
/** Makes a picture smaller and keeps it. Rejects when the browser can't read it. */
export async function keepPhoto(place: PhotoPlace, file: File): Promise<void> {
  const small =
    file.type === 'application/pdf' ? { blob: file, width: 0, height: 0 } : await shrink(file);
  await adoptPhotos();
  const id = `${Date.now().toString(36)}-${(n++).toString(36).padStart(3, '0')}`;
  await put([[`${drawer(mineOwner(), place)}/${id}`, { id, name: file.name, ...small }]]);
  if (!mineOwner()) noteGuestPhotos(true);
  tellMine();
}

export async function dropPhotos(place: PhotoPlace, ids?: readonly string[]): Promise<void> {
  const all = ids ?? (await photosOf(place)).map((p) => p.id);
  await drop(all.map((id) => `${drawer(mineOwner(), place)}/${id}`));
  tellMine();
}

/** How many this account has here, by kind. */
export async function countPhotos(): Promise<{ visits: number; drafts: number }> {
  await adoptPhotos();
  const mine = drawer(mineOwner());
  const all = await names(mine);
  const visits = all.filter((key) => key.startsWith(`${mine}visit-`)).length;
  return { visits, drafts: all.length - visits };
}

/** Deletes every photo this account has on this phone. */
export async function wipePhotos(): Promise<void> {
  await adoptPhotos();
  await drop(await names(drawer(mineOwner())));
  if (!mineOwner()) noteGuestPhotos(false);
  tellMine();
}

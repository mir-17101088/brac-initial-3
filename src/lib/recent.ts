// The last few pages someone opened, for the search screen. Kept on this phone, each account's apart.
import { readMine, writeMine } from './storage/mine.ts';

export interface Recent {
  /** The link, which also tells entries apart. */
  to: string;
  name: string;
  /** District outline (AtlasDistrict.mark); offices have none. */
  mark?: string;
}
const KEY = 'bd.recent';

export function readRecent(): Recent[] {
  const v = readMine(KEY);
  return Array.isArray(v)
    ? (v as Recent[]).filter((r) => typeof r?.to === 'string' && typeof r.name === 'string')
    : [];
}

export function remember(r: Recent): void {
  writeMine(KEY, [r, ...readRecent().filter((x) => x.to !== r.to)].slice(0, 4));
}

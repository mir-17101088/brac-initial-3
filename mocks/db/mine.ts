// The signed-in user's own state in the browser demo: visits, game rounds, corrections. Kept in
// localStorage so that a reload doesn't lose stamps or today's game.
import type { Schema } from '../../src/api/types.ts';
import { db } from './index.ts';

type Round = Schema<'GameRound'>;
type Correction = Schema<'Correction'>;

export interface Play {
  step: number;
  wrong: string[];
  status: Round['status'];
  points: number;
}
export interface Mine {
  visits: Record<string, string>;
  rounds: Record<string, Play>;
  practice: number;
  weeks: Record<string, Record<string, number>>;
  hidden: boolean;
  corrections: Correction[];
  /** Stories sent in the demo; only their sender sees them. */
  stories?: Schema<'SentStory'>[];
}
/** Files on their way into a story or a report; the sample keeps only what was said about them. */
export const uploads = () =>
  db.collection('uploads', () => new Map<string, Schema<'CreateUploadRequest'>>());

const KEY = 'bd.demo.atlas';
/** Whose state mine() is; the kit sets it for every request. The sample person keeps the old key. */
let owner = 'staff';
export const setOwner = (id: string) => {
  owner = id;
};
const keyOf = () => (owner === 'staff' ? KEY : `${KEY}.${owner}`);
const SEED: Mine = {
  // Sample visits so that the album isn't empty in a demo.
  visits: Object.fromEntries(
    ['29', '26', '56', '50', '41'].map((id) => [id, '2026-12-01T10:00:00+06:00']),
  ),
  rounds: {},
  practice: 0,
  weeks: {},
  hidden: false,
  corrections: [],
};
const disk = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};
export const mine = () =>
  db.collection<Mine>(`atlas ${owner}`, () => {
    const copy = JSON.parse(JSON.stringify(SEED)) as Mine;
    // Sample visits belong to the sample person only; a new account starts empty.
    if (owner !== 'staff') copy.visits = {};
    try {
      return { ...copy, ...(JSON.parse(disk()?.getItem(keyOf()) ?? '{}') as Partial<Mine>) };
    } catch {
      return copy;
    }
  });
export const keep = () => {
  try {
    // The weekly list needs an account, so a guest's points are not kept.
    if (owner === 'guest') mine().weeks = {};
    disk()?.setItem(keyOf(), JSON.stringify(mine()));
  } catch {
    // Private mode or a full disk: the demo simply forgets on reload.
  }
};

/** Signing in after playing as a guest: today's daily round, and its points, go to the account. */
export function adoptGuest(id: string): void {
  const before = owner;
  owner = 'guest';
  const guest = mine();
  const day = Math.floor((Date.now() + 6 * 3_600_000) / 86_400_000);
  const key = `d${day}`;
  const round = guest.rounds[key];
  if (round) {
    delete guest.rounds[key];
    keep();
    owner = id;
    const me = mine();
    if (!me.rounds[key]) {
      me.rounds[key] = round;
      // The week starts on Sunday, as in mocks/handlers/game.ts.
      const sunday = String(day - ((((day - 3) % 7) + 7) % 7));
      if (round.status !== 'open') (me.weeks[sunday] ??= {})[key] = round.points;
      keep();
    }
  }
  owner = before;
}

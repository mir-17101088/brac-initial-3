// Which district is asked when, and which part of the map stays lit. Only the server (today the mock)
// uses this: the app never sees an answer before the round is over.
import { seeded } from './random.ts';

/** Turns between two rounds with the same district, also from one cycle to the next. */
export const GAP = 20;

/**
 * The order of cycle 0, 1, 2 … Every cycle holds each district once; a district that came late in one
 * cycle does not come early in the next. Same secret, same order: nothing has to be stored.
 */
export function schedule(
  ids: readonly string[],
  secret: string,
): (cycle: number) => readonly string[] {
  const orders: string[][] = [seeded(`${secret} 0`).shuffle(ids)];
  return (cycle) => {
    while (orders.length <= cycle) {
      const rng = seeded(`${secret} ${orders.length}`);
      const before = orders[orders.length - 1]!;
      const left = [...ids];
      const next: string[] = [];
      while (left.length) {
        const free = left.filter((id) => ids.length - before.indexOf(id) + next.length > GAP);
        const id = rng.pick(free);
        next.push(id);
        left.splice(left.indexOf(id), 1);
      }
      orders.push(next);
    }
    return orders[cycle]!;
  };
}

export interface Spot {
  id: string;
  x: number;
  y: number;
}

/**
 * The lit part of the map after each clue: 64, 32, 16, 8, 4 districts, each inside the one before. The
 * map is cut in half along a random line again and again. The line depends on the half, never on the
 * answer: all districts in a lit part would light the same part, so its shape gives nothing away.
 */
export function litArea(
  spots: readonly Spot[],
  answer: string,
  step: number,
  seed: string,
): string[] {
  let cell = [...spots];
  let path = '';
  for (let i = 0; i < step; i++) {
    const rng = seeded(`${seed} ${path}`);
    // Of three random directions the one in which the part is longest: it stays compact.
    const cuts = [0, 1, 2].map(() => {
      const a = rng.float() * Math.PI;
      const along = (s: Spot) => s.x * Math.cos(a) + s.y * Math.sin(a);
      const sorted = [...cell].sort((p, q) => along(p) - along(q) || (p.id < q.id ? -1 : 1));
      return { sorted, length: along(sorted[sorted.length - 1]!) - along(sorted[0]!) };
    });
    const { sorted } = cuts.reduce((p, q) => (q.length > p.length ? q : p));
    const low = sorted.slice(0, sorted.length / 2);
    const inLow = low.some((s) => s.id === answer);
    cell = inLow ? low : sorted.slice(sorted.length / 2);
    path += inLow ? 'a' : 'b';
  }
  // Sorted by id: the order says nothing either.
  return cell.map((s) => s.id).sort();
}

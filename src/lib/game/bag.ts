// Draws without repeats: like taking marbles out of a bag. Nothing comes back until the bag is empty,
// and it is remembered between visits. When it is filled again, the last few stay out a little longer.
import { chance, type Rng } from './random.ts';

export interface BagState {
  /** Taken since the bag was last full, oldest first. */
  used: readonly string[];
  /** Taken just before it was filled: they wait, and one comes back with every draw. */
  held: readonly string[];
}
export interface BagStore {
  read: (name: string) => BagState | undefined;
  write: (name: string, state: BagState) => void;
}

/** Changes when the way bags are kept changes: older notes are then ignored. */
const KEY = 'bd.game.bags.1';
const words = (v: unknown): string[] => (typeof v === 'string' && v ? v.split(' ') : []);

/** Keeps bags on the phone. Without storage (private mode, full disk) they last until the app closes. */
export function phoneStore(disk: () => Storage = () => localStorage): BagStore {
  let bags: Map<string, BagState> | undefined;
  const load = (): Map<string, BagState> => {
    const out = new Map<string, BagState>();
    try {
      const kept: unknown = JSON.parse(disk().getItem(KEY) ?? '{}');
      if (kept && typeof kept === 'object')
        Object.entries(kept).forEach(([name, v]: [string, unknown]) => {
          if (Array.isArray(v)) out.set(name, { used: words(v[0]), held: words(v[1]) });
        });
    } catch {
      // Blocked or broken: start with full bags.
    }
    return out;
  };
  return {
    read: (name) => (bags ??= load()).get(name),
    write: (name, state) => {
      bags ??= load();
      bags.set(name, state);
      const plain: Record<string, [string, string]> = {};
      bags.forEach((s, n) => (plain[n] = [s.used.join(' '), s.held.join(' ')]));
      try {
        disk().setItem(KEY, JSON.stringify(plain));
      } catch {
        // Full or blocked: the copy in memory still keeps this visit free of repeats.
      }
    },
  };
}
const phone = phoneStore();

export interface BagOptions {
  rng?: Rng;
  store?: BagStore;
  /** How many of the last ones wait after a refill (never more than half the bag). */
  rest?: number;
}

export interface Bag {
  /**
   * Takes one item. `cost` says what suits now, lower is better: it chooses among what is left in the
   * bag, and never brings back what has been used.
   */
  draw: (cost?: (item: string) => number) => string;
  /** How many are left before the bag is filled again. */
  left: () => number;
}

/** `items` are ids without spaces. The same `name` continues where the last visit stopped. */
export function openBag(
  name: string,
  items: readonly string[],
  { rng = chance(), store = phone, rest = 8 }: BagOptions = {},
): Bag {
  if (!items.length) throw new Error(`Empty bag: ${name}`);
  const known = new Set(items);
  const hold = Math.min(rest, Math.floor(items.length / 2));
  const state = (): BagState => {
    // The list may have changed since the last visit: what is gone is forgotten.
    const s = store.read(name);
    const still = (list: readonly string[] = []) => [...new Set(list)].filter((i) => known.has(i));
    const [used, held] = [still(s?.used), still(s?.held)];
    return used.length >= known.size
      ? { used: [], held: hold ? used.slice(-hold) : [] }
      : { used, held };
  };
  return {
    left: () => known.size - state().used.length,
    draw: (cost = () => 0) => {
      const { used, held } = state();
      const out = new Set([...used, ...held]);
      let least = Infinity;
      let best: string[] = [];
      items.forEach((i) => {
        if (out.has(i)) return;
        const c = cost(i);
        if (c > least) return;
        if (c < least) best = [];
        least = c;
        best.push(i);
      });
      // Only the waiting ones are left: the one that has waited longest.
      const item = best.length ? rng.pick(best) : held.find((i) => !used.includes(i))!;
      store.write(name, { used: [...used, item], held: held.filter((i) => i !== item).slice(1) });
      return item;
    },
  };
}

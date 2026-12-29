// "How far?": five pairs of district towns, guessed in kilometres by road.
import { bn } from '../../lib/format/index.ts';
import { openBag, type BagOptions } from '../../lib/game/bag.ts';
import { isPlan, KM_PER_UNIT, planTrip, type Network, type Plan } from '../../lib/travel/index.ts';

export const ROUNDS = 5;
export const STEP = 10;

export interface Pair {
  from: string;
  to: string;
  plan: Plan;
}

/** Kilometres by road, round by round: the farther apart, the harder to guess. */
const BANDS = [
  [40, 120],
  [80, 180],
  [120, 250],
  [180, 330],
  [250, 420],
] as const;
/** Roads are about a third longer than the straight line: good enough to choose a town by. */
const DETOUR = 1.35;

/** The next pair, farther apart than the last. Towns come out of a bag that goes on between games. */
export function pickPair(
  net: Network,
  used: readonly string[],
  options: BagOptions = {},
): Pair | null {
  const bag = openBag('far', Object.keys(net.towns).sort(), options);
  const [low, high] = BANDS[Math.min(used.length / 2, BANDS.length - 1)]!;
  const spot = (id: string) => ({ x: net.towns[id]![0], y: net.towns[id]![1], town: id });
  for (let tries = 0; tries < 12; tries++) {
    const from = bag.draw((id) => (used.includes(id) ? 1 : 0));
    const a = spot(from);
    const to = bag.draw((id) => {
      if (id === from || used.includes(id)) return 9999;
      const b = spot(id);
      const km = Math.hypot(a.x - b.x, a.y - b.y) * KM_PER_UNIT * DETOUR;
      return Math.round(Math.max(0, low - km, km - high));
    });
    if (from === to || used.includes(to)) continue;
    const plan = planTrip(net, 'road', a, spot(to));
    if (isPlan(plan) && plan.km >= 30 && plan.km <= 480) return { from, to, plan };
  }
  return null;
}

/** "রাস্তায় ~২৩২ কিমি। আপনি ৪০ কিমি কম বলেছেন।" */
export function verdict(km: number, guess: number): string {
  const off = Math.round(guess - km);
  if (Math.abs(off) <= km * 0.1) return 'একদম কাছাকাছি!';
  return `আপনি ${bn(Math.abs(off))} কিমি ${off < 0 ? 'কম' : 'বেশি'} বলেছেন।`;
}

export const average = (offs: readonly number[]): number =>
  Math.round(offs.reduce((a, b) => a + b, 0) / (offs.length || 1));

// The centres round a place, measured in a straight line.
import { bn } from '../../lib/format/index.ts';
import { KM_PER_UNIT } from '../../lib/travel/index.ts';
import type { Office } from './offices.ts';

export interface Spot {
  x: number;
  y: number;
}
const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** The `n` nearest of `points`, nearest first. Guessed positions are left out: they may be anywhere. */
export function nearest<T extends Spot & { id: string; approx?: boolean }>(
  points: readonly T[],
  at: Spot,
  n: number,
  not?: string,
): { point: T; km: number }[] {
  return points
    .filter((p) => !p.approx && p.id !== not)
    .map((point) => ({ point, km: gap(point, at) * KM_PER_UNIT }))
    .sort((a, b) => a.km - b.km)
    .slice(0, n);
}

/** Of several centres the one in their middle, where the way to all of them leads. */
export function middle(rows: readonly Office[]): Office | undefined {
  const sure = rows.filter((o) => o.position === 'exact');
  if (!sure.length) return undefined;
  const mean = {
    x: sure.reduce((s, o) => s + o.x, 0) / sure.length,
    y: sure.reduce((s, o) => s + o.y, 0) / sure.length,
  };
  return sure.reduce((a, b) => (gap(b, mean) < gap(a, mean) ? b : a));
}

export function farText(km: number): string {
  if (km < 0.1) return 'একই জায়গায়';
  if (km < 1) return `~${bn(Math.round(km * 10) * 100)} মিটার`;
  return `~${bn(km, km < 10 ? 1 : 0)} কিমি`;
}

import { KM_PER_UNIT } from '../../lib/travel/index.ts';

export interface Spot {
  x: number;
  y: number;
}

/** Points within `km` of a place, nearest first, with their distance. */
export function around<T extends Spot>(
  points: readonly T[],
  at: Spot,
  km: number,
): { point: T; km: number }[] {
  const out: { point: T; km: number }[] = [];
  for (const point of points) {
    const d = Math.hypot(point.x - at.x, point.y - at.y) * KM_PER_UNIT;
    if (d <= km) out.push({ point, km: d });
  }
  return out.sort((a, b) => a.km - b.km);
}

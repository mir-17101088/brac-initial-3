// What a journey passes: offices close to the line and districts in travel order, each with the
// share of the way (0 to 1) at which it is met. Pure, so it is tested without a map.
import { bn } from '../../lib/format/index.ts';
import {
  KM_PER_UNIT,
  lengths,
  toLatLon,
  type Mode,
  type Leg,
  type Network,
  type Place,
  type Plan,
} from '../../lib/travel/index.ts';

export interface Met {
  /** Index in the list of places that was asked about. */
  i: number;
  at: number;
  /** Distance from the line, in km. */
  off: number;
}

/** Places within `km` of the line, in the order they are passed. */
export function passed(
  line: Float32Array,
  places: readonly { x: number; y: number }[],
  km: number,
): Met[] {
  const r = km / KM_PER_UNIT;
  const run = lengths(line);
  const total = run[run.length - 1] || 1;
  // Pieces of the line by square of the map, so that each place looks only at pieces near it.
  const near = new Map<number, number[]>();
  const key = (x: number, y: number) => Math.floor(x / r) * 4096 + Math.floor(y / r);
  for (let i = 1; i < run.length; i++) {
    const [ax, ay, bx, by] = [line[2 * i - 2]!, line[2 * i - 1]!, line[2 * i]!, line[2 * i + 1]!];
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / r) + 1;
    let last = -1;
    for (let s = 0; s <= steps; s++) {
      const k = key(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps);
      if (k === last) continue;
      last = k;
      const here = near.get(k);
      if (here) here.push(i);
      else near.set(k, [i]);
    }
  }
  const out: Met[] = [];
  places.forEach((p, i) => {
    let gap = r;
    let at = -1;
    for (const dx of [-r, 0, r])
      for (const dy of [-r, 0, r])
        for (const s of near.get(key(p.x + dx, p.y + dy)) ?? []) {
          const [ax, ay] = [line[2 * s - 2]!, line[2 * s - 1]!];
          const [ex, ey] = [line[2 * s]! - ax, line[2 * s + 1]! - ay];
          const L = ex * ex + ey * ey;
          const t = L ? Math.max(0, Math.min(1, ((p.x - ax) * ex + (p.y - ay) * ey) / L)) : 0;
          const d = Math.hypot(p.x - ax - t * ex, p.y - ay - t * ey);
          if (d >= gap) continue;
          gap = d;
          at = (run[s - 1]! + (run[s]! - run[s - 1]!) * t) / total;
        }
    if (at >= 0) out.push({ i, at, off: gap * KM_PER_UNIT });
  });
  return out.sort((a, b) => a.at - b.at);
}

/** Districts the line runs through, in travel order. `find` names the district at a place. */
export function crossed(
  line: Float32Array,
  find: (x: number, y: number) => string | undefined,
): { id: string; at: number }[] {
  const run = lengths(line);
  const total = run[run.length - 1] || 1;
  const out = new Map<string, number>();
  let done = -Infinity;
  for (let i = 0; i < run.length; i++) {
    if (run[i]! - done < 3 && i < run.length - 1) continue; // about every 1.5 km
    done = run[i]!;
    const id = find(line[2 * i]!, line[2 * i + 1]!);
    if (id && !out.has(id)) out.set(id, done / total);
  }
  return Array.from(out, ([id, at]) => ({ id, at }));
}

const WORD = [
  'শূন্য',
  'এক',
  'দুই',
  'তিন',
  'চার',
  'পাঁচ',
  'ছয়',
  'সাত',
  'আট',
  'নয়',
  'দশ',
  'এগারো',
  'বারো',
];
/** Half hours as people say them: 0.5 আধা, 1.5 দেড়, 2.5 আড়াই, 7.5 সাড়ে সাত. */
function say(h: number): string {
  if (h === 0.5) return 'আধা';
  if (h === 1.5) return 'দেড়';
  if (h === 2.5) return 'আড়াই';
  const whole = Math.floor(h);
  return `${h > whole ? 'সাড়ে ' : ''}${WORD[whole] ?? bn(whole)}`;
}
/** [3, 4.5] -> "প্রায় তিন থেকে সাড়ে চার ঘণ্টা". */
export function hoursText([low, high]: readonly [number, number]): string {
  return `প্রায় ${low === high ? say(low) : `${say(low)} থেকে ${say(high)}`} ঘণ্টা`;
}

/** "ট্রেনে সোনাপুর, তারপর সড়কপথে ভোলা": where one changes. A short way to the station isn't told. */
export function changes(plan: Plan, end: string): string {
  const at = plan.legs.findIndex((l) => l.kind === 'rail' || l.kind === 'launch');
  const ride = plan.legs[at];
  if (!ride) return 'সড়কপথে';
  const long = (legs: readonly Leg[]) => legs.reduce((s, l) => s + l.km, 0) > 8;
  const by = ride.kind === 'rail' ? 'ট্রেনে' : 'লঞ্চে';
  const after = long(plan.legs.slice(at + 1));
  const parts = [
    ...(long(plan.legs.slice(0, at)) ? [`সড়কপথে ${ride.from}`] : []),
    `${by} ${after ? ride.to : end}`,
    ...(after ? [`সড়কপথে ${end}`] : []),
  ];
  const last = parts.pop()!;
  return parts.length ? `${parts.join(', ')}, তারপর ${last}` : last;
}

/** The railway station nearest to a place, with the straight distance in km. */
export function nearestStation(net: Network, p: Place): { name: string; km: number } | undefined {
  let best: { name: string; km: number } | undefined;
  for (const s of net.stations) {
    const km = Math.hypot(s.x - p.x, s.y - p.y) * KM_PER_UNIT;
    if (!best || km < best.km) best = { name: s.name, km };
  }
  return best;
}

const TRAVEL: Record<Mode, string> = {
  road: '&travelmode=driving',
  rail: '&travelmode=transit',
  river: '',
};

/** Google Maps with both ends filled in. */
export function googleMaps(from: Place, to: Place, mode: Mode): string {
  const at = (p: Place) =>
    toLatLon(p.x, p.y)
      .map((v) => v.toFixed(5))
      .join('%2C');
  return `https://www.google.com/maps/dir/?api=1&origin=${at(from)}&destination=${at(to)}${TRAVEL[mode]}`;
}

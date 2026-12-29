// Plans a journey between two places by road, rail or river, on the real map lines.
// Distances are measured along the mapped lines. Times are estimates from average speeds
// (below) and always shown as a range with "প্রায়"; they are not a timetable.
import { ROAD, search, type Found, type Graph, type Network, type Start } from './network.ts';
import { joinLines, KM_PER_UNIT, lengths, reversed } from './polyline.ts';
import { toMapUnits } from './project.ts';

export type Mode = 'road' | 'rail' | 'river';
export interface Place {
  x: number;
  y: number;
  /** Set when the place is a district town: rail trips then use the town's own station. */
  town?: string;
}
export interface Leg {
  /** `local`: between the place and the nearest mapped road, station or ghat; drawn straight, km estimated. */
  kind: 'road' | 'ferry' | 'rail' | 'launch' | 'local';
  km: number;
  line: Float32Array;
  /** Named ends, where the leg has them: a station, a ghat, a ferry crossing. */
  from?: string;
  to?: string;
  name?: string;
}
export interface Plan {
  mode: Mode;
  legs: Leg[];
  km: number;
  /** Hours, low and high. */
  hours: [number, number];
  line: Float32Array;
  /** Rail only: the track width changes on the way, so you change trains. */
  change?: boolean;
}
/** `far-*`: there is a line, but the trip would go so far round that it makes no sense. */
export type NoPlan = {
  none: 'same' | 'no-rail' | 'no-launch' | 'no-road' | 'far-rail' | 'far-launch';
};

/** Average speeds in km/h, long stops and city traffic included. */
export const SPEED = { motorway: 65, trunk: 42, primary: 36, secondary: 28, rail: 54, launch: 20 };
const ROAD_SPEED = [SPEED.motorway, SPEED.trunk, SPEED.primary, SPEED.secondary, 12, 20];
/** Waiting, boarding and landing at a vehicle ferry, in hours. */
const FERRY_WAIT = 1.1;
/** A place may be this far from a railway station or ghat and still use it (km, straight line). */
const REACH = { rail: 45, launch: 40 };

const straight = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y) * KM_PER_UNIT;

interface Snap {
  link: number;
  /** The nearest spot lies on the piece that starts at this point of the link's line. */
  k: number;
  at: [number, number];
  /** Share of the link's length before the spot. */
  f: number;
  gap: number;
  /** Hours added for passing over a nearer road; not part of the trip's time. */
  extra: number;
}
/** Local roads wind: a straight km is about 1.3 km on the ground, at about 18 km/h. */
const WIND = 1.3;
const LOCAL = 18;
/** From here on the stretch off the mapped road is a part of its own, with its length. */
const OWN_PART = 0.7;

const boxes = new WeakMap<Graph, Float32Array>();
function boxesOf(g: Graph): Float32Array {
  let b = boxes.get(g);
  if (!b) {
    b = new Float32Array(g.lines.length * 4);
    g.lines.forEach((l, i) => {
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let j = 0; j < l.length; j += 2) {
        x0 = Math.min(x0, l[j]!);
        x1 = Math.max(x1, l[j]!);
        y0 = Math.min(y0, l[j + 1]!);
        y1 = Math.max(y1, l[j + 1]!);
      }
      b!.set([x0, y0, x1, y1], i * 4);
    });
    boxes.set(g, b);
  }
  return b;
}

/**
 * Where a place can join the road: the nearest spot, and spots on other roads a little farther
 * off. Without those a place on a river bank could be sent round by the far bank.
 */
function snaps(g: Graph, p: Place): Snap[] {
  const box = boxesOf(g);
  const all: Snap[] = [];
  let least = Infinity;
  const reach = () => least * 1.6 + 8;
  for (let i = 0; i < g.lines.length; i++) {
    if (g.cls[i]! >= ROAD.ferry) continue;
    const ox = Math.max(box[4 * i]! - p.x, 0, p.x - box[4 * i + 2]!);
    const oy = Math.max(box[4 * i + 1]! - p.y, 0, p.y - box[4 * i + 3]!);
    if (ox * ox + oy * oy > reach() ** 2) continue;
    const l = g.lines[i]!;
    let best = Infinity;
    let k = 0;
    let at: [number, number] = [l[0]!, l[1]!];
    for (let j = 2; j < l.length; j += 2) {
      const ax = l[j - 2]!;
      const ay = l[j - 1]!;
      const dx = l[j]! - ax;
      const dy = l[j + 1]! - ay;
      const L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / L)) : 0;
      const ex = p.x - ax - t * dx;
      const ey = p.y - ay - t * dy;
      const d = ex * ex + ey * ey;
      if (d < best) {
        best = d;
        k = j / 2 - 1;
        at = [ax + t * dx, ay + t * dy];
      }
    }
    const gap = Math.sqrt(best);
    least = Math.min(least, gap);
    all.push({ link: i, k, at, f: 0, gap, extra: 0 });
  }
  return all
    .filter((s) => s.gap <= reach())
    .sort((a, b) => a.gap - b.gap)
    .slice(0, 16)
    .map((s) => {
      const l = g.lines[s.link]!;
      const before = share(l, s.k);
      const whole = lengths(l)[l.length / 2 - 1]! || 1;
      const on = Math.hypot(s.at[0] - l[2 * s.k]!, s.at[1] - l[2 * s.k + 1]!) / whole;
      return {
        ...s,
        f: Math.min(1, before + on),
        gap: s.gap * KM_PER_UNIT,
        extra: ((s.gap - least) * KM_PER_UNIT * WIND) / 8,
      };
    });
}

const share = (l: Float32Array, k: number) => {
  let a = 0;
  let b = 0;
  for (let i = 1; i < l.length / 2; i++) {
    const d = Math.hypot(l[2 * i]! - l[2 * i - 2]!, l[2 * i + 1]! - l[2 * i - 1]!);
    if (i <= k) a += d;
    else b += d;
  }
  return a / (a + b || 1);
};

const roadHours = (g: Graph, i: number) =>
  g.km[i]! / ROAD_SPEED[g.cls[i]!]! + (g.cls[i] === ROAD.ferry ? FERRY_WAIT : 0);

const off = (s: Snap) => (s.gap * WIND) / LOCAL;

/** The cheapest way from a place to each junction beside it. */
function exits(g: Graph, all: readonly Snap[]): Map<number, { cost: number; s: Snap }> {
  const out = new Map<number, { cost: number; s: Snap }>();
  for (const s of all) {
    const h = roadHours(g, s.link);
    const add = (node: number, cost: number) => {
      const was = out.get(node);
      if (!was || cost < was.cost) out.set(node, { cost, s });
    };
    add(g.a[s.link]!, off(s) + s.extra + h * s.f);
    add(g.b[s.link]!, off(s) + s.extra + h * (1 - s.f));
  }
  return out;
}
/** The piece of a link between a place's spot and the junction the search used. */
function stub(g: Graph, s: Snap, node: number): { line: Float32Array; km: number } {
  const l = g.lines[s.link]!;
  const spot = Float32Array.from(s.at);
  return g.a[s.link] === node
    ? { line: joinLines([spot, reversed(l.slice(0, 2 * s.k + 2))]), km: g.km[s.link]! * s.f }
    : { line: joinLines([spot, l.slice(2 * s.k + 2)]), km: g.km[s.link]! * (1 - s.f) };
}

function roadPlan(net: Network, from: Place, to: Place, closed = -1): Plan | NoPlan {
  const g = net.road;
  const A = snaps(g, from).filter((s) => s.link !== closed);
  const B = snaps(g, to).filter((s) => s.link !== closed);
  // Both on one road, with no junction between them.
  let direct: { a: Snap; b: Snap; cost: number } | null = null;
  for (const a of A)
    for (const b of B) {
      if (a.link !== b.link) continue;
      const cost = roadHours(g, a.link) * Math.abs(a.f - b.f) + off(a) + off(b) + a.extra + b.extra;
      if (!direct || cost < direct.cost) direct = { a, b, cost };
    }
  const outA = exits(g, A);
  const outB = exits(g, B);
  const list = (m: typeof outA): Start[] => [...m].map(([node, { cost }]) => ({ node, cost }));
  const found = search(g, list(outA), list(outB), (i) =>
    i === closed ? Infinity : roadHours(g, i),
  );
  const legs: Leg[] = [];
  let run: Float32Array[] = [];
  let km = 0;
  const flush = () => {
    if (run.length) legs.push({ kind: 'road', km, line: joinLines(run) });
    run = [];
    km = 0;
  };
  // The stretch off the road: part of the road leg when short, a part of its own when long.
  const edge = (p: Place, s: Snap, first: boolean) => {
    const line = Float32Array.from(first ? [p.x, p.y, ...s.at] : [...s.at, p.x, p.y]);
    if (s.gap >= OWN_PART) {
      flush();
      legs.push({ kind: 'local', km: s.gap * WIND, line });
    } else {
      run.push(line);
      km += s.gap;
    }
  };
  if (direct && (!found || direct.cost <= found.cost)) {
    const { a, b, cost } = direct;
    const l = g.lines[a.link]!;
    const fwd = a.f <= b.f;
    const [lo, hi] = fwd ? [a, b] : [b, a];
    const cut = joinLines([
      Float32Array.from(lo.at),
      l.slice(2 * lo.k + 2, 2 * hi.k + 2),
      Float32Array.from(hi.at),
    ]);
    edge(from, a, true);
    run.push(fwd ? cut : reversed(cut));
    km += g.km[a.link]! * Math.abs(a.f - b.f);
    edge(to, b, false);
    flush();
    return finish('road', legs, cost - a.extra - b.extra);
  }
  if (!found || !isFinite(found.cost)) return { none: 'no-road' };
  const a = outA.get(found.from.node)!.s;
  const b = outB.get(found.to.node)!.s;
  const head = stub(g, a, found.from.node);
  const tail = stub(g, b, found.to.node);
  edge(from, a, true);
  run.push(head.line);
  km += head.km;
  for (const { i, back } of found.links) {
    const line = back ? reversed(g.lines[i]!) : g.lines[i]!;
    if (g.cls[i] === ROAD.ferry) {
      flush();
      legs.push({ kind: 'ferry', km: g.km[i]!, line, name: net.ferries[i] ?? 'ফেরি' });
    } else {
      run.push(line);
      km += g.km[i]!;
    }
  }
  run.push(reversed(tail.line));
  km += tail.km;
  edge(to, b, false);
  flush();
  return finish('road', legs, found.cost - a.extra - b.extra);
}

function finish(mode: Mode, legs: Leg[], hours: number, extra: Partial<Plan> = {}): Plan {
  const half = (h: number) => Math.max(0.5, Math.round(h * 2) / 2);
  return {
    mode,
    legs,
    km: legs.reduce((s, l) => s + l.km, 0),
    hours: [half(hours * 0.9), half(hours * 1.25)],
    line: joinLines(legs.map((l) => l.line)),
    ...extra,
  };
}

/** The way to a station or ghat: by road, or straight on when it is close. */
function access(net: Network, from: Place, to: Place): { legs: Leg[]; hours: number } {
  const d = straight(from, to);
  const line = Float32Array.from([from.x, from.y, to.x, to.y]);
  if (d < 1.2) return { legs: [{ kind: 'local', km: d * WIND, line }], hours: d / 8 };
  const p = roadPlan(net, from, to);
  if ('none' in p) return { legs: [{ kind: 'local', km: d * WIND, line }], hours: d / 14 };
  return { legs: p.legs, hours: (p.hours[0] + p.hours[1]) / 2 };
}
const total = (legs: readonly Leg[]) => legs.reduce((s, l) => s + l.km, 0);
/** More than this and nobody would travel that way: a quarter of the country for a town next door. */
const tooFar = (km: number, from: Place, to: Place) => km > 2.4 * straight(from, to) + 30;

function railPlan(net: Network, from: Place, to: Place): Plan | NoPlan {
  const g = net.rail;
  const near = (p: Place) => {
    const own = p.town === undefined ? undefined : net.stations[net.mainStation[p.town] ?? -1];
    if (own) return [{ s: own, d: straight(p, own) }];
    return net.stations
      .map((s) => ({ s, d: straight(p, s) }))
      .sort((a, b) => a.d - b.d)
      .filter((x, i) => x.d < REACH.rail && i < 4);
  };
  const A = near(from);
  const B = near(to);
  if (!A.length || !B.length) return { none: 'no-rail' };
  const cost = (x: { d: number }) => (x.d * 1.35) / 22;
  const found: Found | null = search(
    g,
    A.map((x) => ({ node: x.s.node, cost: cost(x) })),
    B.map((x) => ({ node: x.s.node, cost: cost(x) })),
    (i) => g.km[i]! / SPEED.rail,
  );
  if (!found || !found.links.length) return { none: 'no-rail' };
  const on = A.find((x) => x.s.node === found.from.node)!.s;
  const exit = B.find((x) => x.s.node === found.to.node)!.s;
  // Track width: bit 1 is metre gauge, bit 2 broad gauge (3 carries both, 0 is not recorded).
  // One train can do the trip if either width covers it; short mapping errors are forgiven.
  const missing = (bit: number) =>
    found.links.reduce((s, l) => s + ((g.cls[l.i] || 3) & bit ? 0 : g.km[l.i]!), 0);
  const change = Math.min(missing(1), missing(2)) > 12;
  const km = found.links.reduce((s, l) => s + g.km[l.i]!, 0);
  const first = access(net, from, on);
  const last = access(net, exit, to);
  const land = total(first.legs) + total(last.legs);
  if (land > km) return { none: 'no-rail' };
  if (tooFar(km + land, from, to)) return { none: 'far-rail' };
  const rail: Leg = {
    kind: 'rail',
    km,
    from: on.name,
    to: exit.name,
    line: joinLines(found.links.map(({ i, back }) => (back ? reversed(g.lines[i]!) : g.lines[i]!))),
  };
  return finish(
    'rail',
    [...first.legs, rail, ...last.legs],
    km / SPEED.rail + first.hours + last.hours + (change ? 1 : 0),
    { change },
  );
}

function riverPlan(net: Network, from: Place, to: Place): Plan | NoPlan {
  const ghats = net.launch.ghats;
  let best: { r: number; back: boolean; d: number } | null = null;
  net.launch.routes.forEach((r, i) => {
    const [a, b] = [ghats[r.from]!, ghats[r.to]!].map((g) => ({ x: g.p[0], y: g.p[1] })) as [
      Place,
      Place,
    ];
    for (const back of [false, true]) {
      const [on, end] = back ? [b, a] : [a, b];
      const d1 = straight(from, on);
      const d2 = straight(to, end);
      if (d1 < REACH.launch && d2 < REACH.launch && (!best || d1 + d2 < best.d))
        best = { r: i, back, d: d1 + d2 };
    }
  });
  const pick = best as { r: number; back: boolean; d: number } | null;
  if (!pick) return { none: 'no-launch' };
  const r = net.launch.routes[pick.r]!;
  const [on, end] = pick.back ? [ghats[r.to]!, ghats[r.from]!] : [ghats[r.from]!, ghats[r.to]!];
  const line = pick.back ? reversed(net.launchLines[pick.r]!) : net.launchLines[pick.r]!;
  // From the ends of the drawn course, so that nothing is missing between the ghat and the road.
  const first = access(net, from, { x: line[0]!, y: line[1]! });
  const last = access(net, { x: line[line.length - 2]!, y: line[line.length - 1]! }, to);
  const km = r.d / 10;
  const land = total(first.legs) + total(last.legs);
  if (land * 1.5 > km || tooFar(km + land, from, to)) return { none: 'far-launch' };
  const leg: Leg = {
    kind: 'launch',
    km,
    from: on.name,
    to: end.name,
    line,
  };
  return finish(
    'river',
    [...first.legs, leg, ...last.legs],
    km / SPEED.launch + first.hours + last.hours,
  );
}

/** A stop this far from a place is no help any more (km, straight line). */
const PART_REACH = 130;
/**
 * Where train or launch doesn't come near one end: as close as it goes, and the road for the rest.
 * Null when that makes no sense beside the road: mostly road anyway, or much slower.
 */
export function partTrip(
  net: Network,
  mode: 'rail' | 'river',
  from: Place,
  to: Place,
  road: Plan,
): Plan | null {
  const stops: Place[] =
    mode === 'rail'
      ? net.stations.map(({ x, y }) => ({ x, y }))
      : Object.values(net.launch.ghats).map((g) => ({ x: g.p[0], y: g.p[1] }));
  const served = mode === 'rail' ? REACH.rail : REACH.launch;
  const ends = (p: Place): Place[] => {
    if (mode === 'rail' && p.town !== undefined && net.mainStation[p.town] !== undefined)
      return [p];
    const near = stops
      .map((s) => ({ s, d: straight(p, s) }))
      .filter((x) => x.d < PART_REACH)
      .sort((a, b) => a.d - b.d);
    if (near[0] && near[0].d < served) return [p];
    // Not three stations of one line: the next one may be on the right side of the river.
    const out: Place[] = [];
    for (const { s } of near)
      if (out.length < 3 && out.every((o) => straight(o, s) > 25)) out.push(s);
    return out;
  };
  const [A, B] = [ends(from), ends(to)];
  if (A[0] === from && B[0] === to) return null;
  const way = (a: Place, b: Place) => (a === b ? { legs: [], hours: 0 } : access(net, a, b));
  const first = A.map((a) => way(from, a));
  const last = B.map((b) => way(b, to));
  let best: Plan | null = null;
  A.forEach((a, i) =>
    B.forEach((b, j) => {
      const ride = mode === 'rail' ? railPlan(net, a, b) : riverPlan(net, a, b);
      if ('none' in ride) return;
      const legs = [...first[i]!.legs, ...ride.legs, ...last[j]!.legs].filter((l) => l.km > 0.2);
      const hours = first[i]!.hours + (ride.hours[0] + ride.hours[1]) / 2 + last[j]!.hours;
      const plan = finish(mode, legs, hours, ride.change ? { change: true } : {});
      if (!best || plan.hours[1] < best.hours[1]) best = plan;
    }),
  );
  const plan = best as Plan | null;
  if (!plan) return null;
  const ridden = total(plan.legs.filter((l) => l.kind === 'rail' || l.kind === 'launch'));
  return ridden > 0.4 * plan.km && plan.hours[1] <= road.hours[1] * 1.5 + 1 ? plan : null;
}

export function planTrip(net: Network, mode: Mode, from: Place, to: Place): Plan | NoPlan {
  if (straight(from, to) < 0.3) return { none: 'same' };
  if (mode === 'rail') return railPlan(net, from, to);
  if (mode === 'river') return riverPlan(net, from, to);
  return roadPlan(net, from, to);
}
export const isPlan = (p: Plan | NoPlan): p is Plan => !('none' in p);

/** The two great bridges. Before them these crossings were ferries, and some still run. */
const BRIDGES = [
  { name: 'পদ্মা সেতু', at: toMapUnits(23.4435, 90.261) },
  { name: 'যমুনা সেতু', at: toMapUnits(24.3984, 89.778) },
];
export interface Bridge {
  name: string;
  /** Another way with a vehicle ferry instead, when it isn't absurdly longer. */
  ferry?: Plan;
}
/** Which great bridge a road trip crosses, and whether a ferry could replace it. */
export function bridgeOn(net: Network, trip: Plan, from: Place, to: Place): Bridge | null {
  if (trip.mode !== 'road') return null;
  for (const b of BRIDGES) {
    const [x, y] = b.at;
    if (!nearLine(trip.line, [{ x, y }], 1.5).length) continue;
    const other = roadPlan(net, from, to, snaps(net.road, { x, y })[0]!.link);
    const fits =
      isPlan(other) &&
      other.legs.some((l) => l.kind === 'ferry') &&
      other.hours[0] < trip.hours[0] * 1.7 + 0.5;
    return fits ? { name: b.name, ferry: other } : { name: b.name };
  }
  return null;
}

/** Closest approach of the line to a point, in km (used for "centres near this route"). */
export function nearLine(line: Float32Array, points: readonly Place[], km: number): number[] {
  const r = km / KM_PER_UNIT;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < line.length; i += 2) {
    x0 = Math.min(x0, line[i]!);
    x1 = Math.max(x1, line[i]!);
    y0 = Math.min(y0, line[i + 1]!);
    y1 = Math.max(y1, line[i + 1]!);
  }
  const out: number[] = [];
  points.forEach((p, n) => {
    if (p.x < x0 - r || p.x > x1 + r || p.y < y0 - r || p.y > y1 + r) return;
    for (let i = 2; i < line.length; i += 2) {
      const ax = line[i - 2]!;
      const ay = line[i - 1]!;
      const dx = line[i]! - ax;
      const dy = line[i + 1]! - ay;
      const L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / L)) : 0;
      if (Math.hypot(p.x - ax - t * dx, p.y - ay - t * dy) < r) {
        out.push(n);
        return;
      }
    }
  });
  return out;
}

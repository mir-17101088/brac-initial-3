// Turns OpenStreetMap ways into a small network: junctions, links between them, lengths.
import { km, project, type P, type Projection } from './geom.ts';

export interface LatLon {
  lat: number;
  lon: number;
}
export interface Way {
  pts: LatLon[];
  /** Road class (0 motorway, 1 trunk, 2 primary, 3 secondary) or any other small number. */
  cls: number;
}
export interface Edge {
  a: number;
  b: number;
  cls: number;
  km: number;
  pts: P[];
}
export interface Graph {
  nodes: P[];
  edges: Edge[];
}

const key = (p: LatLon) => `${p.lat.toFixed(7)},${p.lon.toFixed(7)}`;

class Union {
  parent: number[];
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i);
  }
  find(i: number): number {
    while (this.parent[i] !== i) {
      this.parent[i] = this.parent[this.parent[i]!]!;
      i = this.parent[i]!;
    }
    return i;
  }
  join(a: number, b: number) {
    this.parent[this.find(a)] = this.find(b);
  }
}

/** Joins ways into a graph. `join`: junctions closer than this (map units) become one, which also
 *  bridges the two sides of a dual carriageway and stands in for the short link roads. */
export function buildGraph(ways: Way[], pr: Projection, join: number): Graph {
  const seen = new Map<string, number>();
  for (const w of ways)
    w.pts.forEach((p, i) => {
      const k = key(p);
      const end = i === 0 || i === w.pts.length - 1;
      seen.set(k, (seen.get(k) ?? 0) + (end ? 2 : 1));
    });
  const index = new Map<string, number>();
  const nodes: P[] = [];
  const node = (p: LatLon) => {
    const k = key(p);
    let i = index.get(k);
    if (i === undefined) {
      i = nodes.length;
      index.set(k, i);
      nodes.push(project(pr, p.lon, p.lat));
    }
    return i;
  };
  let edges: Edge[] = [];
  for (const w of ways) {
    let run: LatLon[] = [w.pts[0]!];
    let len = 0;
    for (let i = 1; i < w.pts.length; i++) {
      const p = w.pts[i]!;
      len += km(run[run.length - 1]!, p);
      run.push(p);
      if ((seen.get(key(p)) ?? 0) > 1 || i === w.pts.length - 1) {
        edges.push({
          a: node(run[0]!),
          b: node(p),
          cls: w.cls,
          km: len,
          pts: run.map((q) => project(pr, q.lon, q.lat)),
        });
        run = [p];
        len = 0;
      }
    }
  }
  // Cluster junctions.
  const u = new Union(nodes.length);
  const cells = new Map<string, number[]>();
  nodes.forEach(([x, y], i) => {
    const cx = Math.floor(x / join);
    const cy = Math.floor(y / join);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (const j of cells.get(`${cx + dx},${cy + dy}`) ?? [])
          if (Math.hypot(nodes[j]![0] - x, nodes[j]![1] - y) < join) u.join(i, j);
    const k = `${cx},${cy}`;
    const list = cells.get(k);
    if (list) list.push(i);
    else cells.set(k, [i]);
  });
  edges = edges
    .map((e) => ({ ...e, a: u.find(e.a), b: u.find(e.b) }))
    .filter((e) => e.a !== e.b || e.km > 1.5);
  return contract({ nodes, edges: dedupe(edges) });
}

/** Two links between the same junctions with nearly the same length are the two sides of one road. */
function dedupe(edges: Edge[], gauges = false): Edge[] {
  const best = new Map<string, Edge[]>();
  for (const e of edges.slice().sort((p, q) => p.cls - q.cls || p.km - q.km)) {
    const k = e.a < e.b ? `${e.a}-${e.b}` : `${e.b}-${e.a}`;
    const list = best.get(k) ?? [];
    const twin = list.find((o) => Math.abs(o.km - e.km) < 0.25 * Math.max(o.km, 0.3));
    if (twin) {
      // Two railway tracks side by side: trains of either gauge can use the pair.
      if (gauges) twin.cls |= e.cls;
      continue;
    }
    list.push(gauges ? { ...e } : e);
    best.set(k, list);
  }
  return [...best.values()].flat();
}

/** Removes nodes where only one road passes through. */
export function contract(g: Graph, fixed = new Set<number>(), gauges = false): Graph {
  const at = new Map<number, Set<number>>();
  const edges: (Edge | null)[] = g.edges.slice();
  const add = (n: number, e: number) => {
    const s = at.get(n);
    if (s) s.add(e);
    else at.set(n, new Set([e]));
  };
  edges.forEach((e, i) => {
    add(e!.a, i);
    add(e!.b, i);
  });
  const todo = [...at.keys()];
  for (const n of todo) {
    const s = at.get(n)!;
    if (s.size !== 2 || fixed.has(n)) continue;
    const [i, j] = [...s] as [number, number];
    const p = edges[i]!;
    const q = edges[j]!;
    if (p.cls !== q.cls || p.a === p.b || q.a === q.b) continue;
    const head = p.b === n ? p : { ...p, a: p.b, b: p.a, pts: p.pts.slice().reverse() };
    const tail = q.a === n ? q : { ...q, a: q.b, b: q.a, pts: q.pts.slice().reverse() };
    if (head.a === tail.b) continue;
    const merged: Edge = {
      a: head.a,
      b: tail.b,
      cls: p.cls,
      km: p.km + q.km,
      pts: head.pts.concat(tail.pts.slice(1)),
    };
    edges[i] = merged;
    edges[j] = null;
    at.get(merged.b)!.delete(j);
    at.get(merged.b)!.add(i);
    at.delete(n);
  }
  return {
    nodes: g.nodes,
    edges: dedupe(
      edges.filter((e): e is Edge => e !== null),
      gauges,
    ),
  };
}

/** Component number per node, largest first. */
export function components(g: Graph): { of: Map<number, number>; km: number[] } {
  const u = new Union(g.nodes.length);
  g.edges.forEach((e) => u.join(e.a, e.b));
  const len = new Map<number, number>();
  g.edges.forEach((e) => len.set(u.find(e.a), (len.get(u.find(e.a)) ?? 0) + e.km));
  const order = [...len.entries()].sort((a, b) => b[1] - a[1]);
  const rank = new Map(order.map(([r], i) => [r, i]));
  const of = new Map<number, number>();
  g.edges.forEach((e) => [e.a, e.b].forEach((n) => of.set(n, rank.get(u.find(n))!)));
  return { of, km: order.map((o) => o[1]) };
}

/** Cheapest path by a weight; returns the edges in order with their direction. */
export function path(
  g: Graph,
  from: number,
  to: number,
  weight: (e: Edge) => number,
): { edges: { e: Edge; back: boolean }[]; cost: number } | null {
  const at = new Map<number, number[]>();
  g.edges.forEach((e, i) => {
    for (const n of [e.a, e.b]) {
      const s = at.get(n);
      if (s) s.push(i);
      else at.set(n, [i]);
    }
  });
  const dist = new Map<number, number>([[from, 0]]);
  const via = new Map<number, number>();
  const done = new Set<number>();
  const heap: [number, number][] = [[0, from]];
  const swap = (i: number, j: number) => ([heap[i], heap[j]] = [heap[j]!, heap[i]!]);
  const push = (v: [number, number]) => {
    heap.push(v);
    let i = heap.length - 1;
    while (i && heap[(i - 1) >> 1]![0] > heap[i]![0]) {
      swap(i, (i - 1) >> 1);
      i = (i - 1) >> 1;
    }
  };
  const pop = () => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        let m = i;
        for (const c of [2 * i + 1, 2 * i + 2])
          if (c < heap.length && heap[c]![0] < heap[m]![0]) m = c;
        if (m === i) break;
        swap(i, m);
        i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [d, n] = pop();
    if (done.has(n)) continue;
    done.add(n);
    if (n === to) break;
    for (const i of at.get(n) ?? []) {
      const e = g.edges[i]!;
      const m = e.a === n ? e.b : e.a;
      const c = d + weight(e);
      if (c < (dist.get(m) ?? Infinity)) {
        dist.set(m, c);
        via.set(m, i);
        push([c, m]);
      }
    }
  }
  if (!done.has(to)) return null;
  const out: { e: Edge; back: boolean }[] = [];
  let n = to;
  while (n !== from) {
    const e = g.edges[via.get(n)!]!;
    const back = e.a === n;
    out.unshift({ e, back });
    n = back ? e.b : e.a;
  }
  return { edges: out, cost: dist.get(to)! };
}

/** Joins stray parts to the main one across short gaps (a stretch tagged differently on the map). */
export function bridge(
  g: Graph,
  opts: {
    minKm: number;
    gapKm: number;
    unitKm: number;
    cls: number;
    drop: boolean;
    log?: (...a: unknown[]) => void;
  },
): Graph {
  let edges = g.edges.slice();
  const given = new Set<number>();
  for (let round = 0; round < 60; round++) {
    const part = { nodes: g.nodes, edges };
    const c = components(part);
    const used = [...new Set(edges.flatMap((e) => [e.a, e.b]))];
    const stray = c.km.findIndex(
      (len, i) => i > 0 && len > opts.minKm && !given.has(used.find((n) => c.of.get(n) === i)!),
    );
    if (stray < 0) break;
    const main = used.filter((n) => c.of.get(n) === 0);
    let best: [number, number, number] = [Infinity, -1, -1];
    for (const n of used) {
      if (c.of.get(n) !== stray) continue;
      for (const m of main) {
        const d = Math.hypot(g.nodes[n]![0] - g.nodes[m]![0], g.nodes[n]![1] - g.nodes[m]![1]);
        if (d < best[0]) best = [d, n, m];
      }
    }
    const gap = best[0] * opts.unitKm;
    if (gap > opts.gapKm) {
      opts.log?.('apart:', Math.round(c.km[stray]!), 'km,', gap.toFixed(1), 'km from the rest');
      if (opts.drop) edges = edges.filter((e) => c.of.get(e.a) !== stray);
      else given.add(used.find((n) => c.of.get(n) === stray)!);
      continue;
    }
    opts.log?.('joined', Math.round(c.km[stray]!), 'km over a gap of', gap.toFixed(2), 'km');
    given.clear(); // a part set aside earlier may touch the part that has just joined
    edges.push({
      a: best[1],
      b: best[2],
      cls: opts.cls,
      km: gap * 1.2,
      pts: [g.nodes[best[1]]!, g.nodes[best[2]]!],
    });
  }
  return { nodes: g.nodes, edges };
}

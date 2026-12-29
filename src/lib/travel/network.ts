// The travel network: roads, railways and launch routes as a graph the browser can search.
// Built once from public/geo/travel.json (OpenStreetMap data, see data-pipeline/travel).
import { decodeLine } from './polyline.ts';

interface PackedGraph {
  n: number;
  a: number[];
  b: number[];
  c: number[];
  /** Length in tenths of a kilometre. */
  d: number[];
  g: string[];
}
export interface TravelFile {
  v: 1;
  q: number;
  source: string;
  towns: Record<string, [number, number]>;
  road: PackedGraph & { ferries: Record<string, string> };
  rail: PackedGraph & {
    stations: [number, string, number, number][];
    /** The station a district town is known by: district id to station index. */
    main: Record<string, number>;
  };
  launch: {
    ghats: Record<string, { name: string; district: string; p: [number, number] }>;
    routes: { from: string; to: string; d: number; g: string }[];
  };
}

/** Road classes in the file; 4 is a vehicle ferry and 5 a short stretch missing from the map. */
export const ROAD = { motorway: 0, trunk: 1, primary: 2, secondary: 3, ferry: 4, link: 5 } as const;

export interface Graph {
  n: number;
  a: number[];
  b: number[];
  cls: number[];
  km: number[];
  lines: Float32Array[];
  /** Links at each junction. */
  at: number[][];
}
export interface Station {
  node: number;
  name: string;
  x: number;
  y: number;
}
export interface Network {
  towns: Record<string, [number, number]>;
  road: Graph;
  ferries: Record<string, string>;
  rail: Graph;
  stations: Station[];
  mainStation: Record<string, number>;
  launch: TravelFile['launch'];
  launchLines: Float32Array[];
}

function unpack(p: PackedGraph, q: number): Graph {
  const at: number[][] = Array.from({ length: p.n }, () => []);
  p.a.forEach((a, i) => {
    at[a]!.push(i);
    if (p.b[i] !== a) at[p.b[i]!]!.push(i);
  });
  return {
    n: p.n,
    a: p.a,
    b: p.b,
    cls: p.c,
    km: p.d.map((d) => Math.max(d / 10, 0.02)),
    lines: p.g.map((g) => decodeLine(g, q)),
    at,
  };
}

export function readNetwork(f: TravelFile): Network {
  return {
    towns: f.towns,
    road: unpack(f.road, f.q),
    ferries: f.road.ferries,
    rail: unpack(f.rail, f.q),
    stations: f.rail.stations.map(([node, name, x, y]) => ({ node, name, x, y })),
    mainStation: f.rail.main,
    launch: f.launch,
    launchLines: f.launch.routes.map((r) => decodeLine(r.g, f.q)),
  };
}

export interface Start {
  node: number;
  cost: number;
}
export interface Found {
  /** Links in travel order; `back` when a link is travelled from b to a. */
  links: { i: number; back: boolean }[];
  from: Start;
  to: Start;
  cost: number;
}

/** Dijkstra from any of `starts` to any of `ends`, each with a cost already spent. */
export function search(
  g: Graph,
  starts: readonly Start[],
  ends: readonly Start[],
  weight: (i: number) => number,
): Found | null {
  const dist = new Float64Array(g.n).fill(Infinity);
  const via = new Int32Array(g.n).fill(-1);
  const heap: [number, number][] = [];
  const push = (cost: number, node: number) => {
    heap.push([cost, node]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p]![0] <= heap[i]![0]) break;
      [heap[p], heap[i]] = [heap[i]!, heap[p]!];
      i = p;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1;
        let m = i;
        if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l;
        if (l + 1 < heap.length && heap[l + 1]![0] < heap[m]![0]) m = l + 1;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i]!, heap[m]!];
        i = m;
      }
    }
    return top;
  };
  for (const s of starts)
    if (s.cost < dist[s.node]!) {
      dist[s.node] = s.cost;
      push(s.cost, s.node);
    }
  const goal = new Map(ends.map((e) => [e.node, e.cost]));
  let best: { node: number; cost: number } | null = null;
  while (heap.length) {
    const [cost, node] = pop();
    if (cost > dist[node]!) continue;
    if (best && cost >= best.cost) break;
    const rest = goal.get(node);
    if (rest !== undefined && (!best || cost + rest < best.cost))
      best = { node, cost: cost + rest };
    for (const i of g.at[node]!) {
      const next = g.a[i] === node ? g.b[i]! : g.a[i]!;
      const c = cost + weight(i);
      if (c < dist[next]!) {
        dist[next] = c;
        via[next] = i;
        push(c, next);
      }
    }
  }
  if (!best) return null;
  const links: Found['links'] = [];
  let node = best.node;
  const started = new Map(starts.map((s) => [s.node, s.cost]));
  while (!(started.has(node) && dist[node] === started.get(node))) {
    const i = via[node]!;
    if (i < 0) break;
    const back = g.a[i] === node;
    links.push({ i, back });
    node = back ? g.b[i]! : g.a[i]!;
  }
  links.reverse();
  return {
    links,
    from: { node, cost: started.get(node) ?? 0 },
    to: { node: best.node, cost: goal.get(best.node)! },
    cost: best.cost,
  };
}

// Builds the public map files from the OpenStreetMap extracts (fetch.mjs):
//   public/geo/travel.json   roads, railways, launch routes, stations, district towns (routing + drawing)
// Rivers, lakes and forests are built by water.ts.
// Run: node data-pipeline/travel/build.ts      Data © OpenStreetMap contributors, ODbL 1.0.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { encode, km, project, simplify, Q, type P, type Projection } from './geom.ts';
import {
  bridge,
  buildGraph,
  components,
  contract,
  path,
  type Edge,
  type Graph,
  type LatLon,
  type Way,
} from './graph.ts';

interface Osm {
  type: 'way' | 'node' | 'relation';
  id: number;
  lat: number;
  lon: number;
  geometry: LatLon[];
  members?: { type: string; role: string; geometry?: LatLon[] }[];
  tags: Record<string, string>;
}
const osm = (n: string) =>
  (JSON.parse(readFileSync(`.cache/osm/${n}.json`, 'utf8')) as { elements: Osm[] }).elements;
const { projection: pr } = JSON.parse(
  readFileSync('data-pipeline/out/geo/national.json', 'utf8'),
) as {
  projection: Projection;
};
const at = (p: LatLon) => project(pr, p.lon, p.lat);
const { districts } = JSON.parse(readFileSync('mocks/fixtures/admin-areas.json', 'utf8')) as {
  districts: { id: string; name: { bn: string; en: string } }[];
};
const log = (...a: unknown[]) => console.log(...a);
const sum = (e: Edge[]) => Math.round(e.reduce((s, x) => s + x.km, 0));

/* ---------- district towns ---------- */
const norm = (s = '') =>
  s
    .normalize('NFC')
    .replace(/\u09dc|\u09a1\u09bc/g, '\u09a1\u09bc')
    .replace(/\u09df|\u09af\u09bc/g, '\u09af\u09bc')
    .replace(/\u09c0/g, '\u09bf')
    .replace(/\u09c2/g, '\u09c1')
    .trim();
const places = osm('places');
const towns = districts.map((d) => {
  const hits = places.filter(
    (p) =>
      [p.tags.name, p.tags['name:bn']].some((n) => norm(n) === norm(d.name.bn)) ||
      p.tags['name:en']?.toLowerCase() === d.name.en.toLowerCase(),
  );
  const best = hits.sort(
    (a, b) => Number(b.tags.place === 'city') - Number(a.tags.place === 'city'),
  )[0];
  if (!best) throw new Error(`No town found for ${d.name.en}`);
  return { id: d.id, lat: best.lat, lon: best.lon, p: at(best) };
});

/* ---------- roads ---------- */
const UNIT = 0.489;
const CLS: Record<string, number> = { motorway: 0, trunk: 1, primary: 2, secondary: 3 };
const FERRY = 4;
const LINK = 5;
const roadWays: Way[] = osm('roads').map((w) => ({ pts: w.geometry, cls: CLS[w.tags.highway!]! }));
let road = buildGraph(roadWays, pr, 0.16);
// First the short gaps, so that a missing bridge approach isn't replaced by a ferry detour.
road = bridge(road, { minKm: 12, gapKm: 0.7, unitKm: UNIT, cls: LINK, drop: false, log });
const usedNodes = (g: Graph) => [...new Set(g.edges.flatMap((e) => [e.a, e.b]))];
const nearest = (g: Graph, p: P, ok: (n: number) => boolean = () => true) => {
  let best: [number, number] = [Infinity, -1];
  for (const n of usedNodes(g)) {
    const d = Math.hypot(g.nodes[n]![0] - p[0], g.nodes[n]![1] - p[1]);
    if (d < best[0] && ok(n)) best = [d, n];
  }
  return best;
};
// Vehicle ferries that carry a main road over a river (OSM way ids; the services are run by BIWTC or the roads department).
const FERRIES: Record<number, string> = {
  28912014: 'দৌলতদিয়া–পাটুরিয়া',
  161137029: 'চাঁদপুর–শরীয়তপুর',
  331456138: 'বাইনচটকি–বড়ইতলা',
  331456139: 'আমতলী–পুরাকাটা',
  405440947: 'লাহারহাট–ভেদুরিয়া',
  469292484: 'ভোলা–লক্ষ্মীপুর',
  913478595: 'আরিচা–কাজিরহাট',
  468641436: 'বিশনন্দী–কড়ইকান্দি',
  // Also on the BIWTC ferry list (biwtc.gov.bd, "ফেরী ঘাটসমূহ", updated 30 August 2026).
  936740289: 'চিলমারী–রৌমারী',
  886250774: 'চেয়ারম্যান ঘাট–নলচিরা',
  886250773: 'কুমিরা–গুপ্তছড়া',
  // Passenger boats only: the sole way to these islands, or by far the shorter one.
  886255428: 'মগনামা–বড়ঘোপ (নৌকা)',
  85651729: 'কক্সবাজার–মহেশখালী (নৌকা)',
  886247722: 'তজুমদ্দিন–মনপুরা (নৌকা)',
  1302362637: 'পানপট্টি–কোড়ালিয়া (নৌকা)',
};
// On the BIWTC list (6 km) but not on the map: a straight line between the two road ends.
const UNMAPPED = [
  {
    name: 'ধাওয়াপাড়া–নাজিরগঞ্জ',
    geometry: [
      { lat: 23.794, lon: 89.588 },
      { lat: 23.829, lon: 89.53 },
    ],
  },
];
const ferryNames: string[] = [];
/** The road junction at a ghat. A ghat with no main road near gets a short stub, so that trips can start there. */
const landing = (p: P): [number, number] => {
  const hit = nearest(road, p);
  if (hit[0] * UNIT < 6) return hit;
  const n = road.nodes.push(p) - 1;
  const m = road.nodes.push([p[0] + 0.4, p[1]]) - 1;
  road.edges.push({ a: n, b: m, cls: CLS.secondary!, km: 0.2, pts: [p, road.nodes[m]!] });
  return [0, n];
};
const crossings = [
  ...osm('ferry').flatMap((f) =>
    f.type === 'way' && FERRIES[f.id] ? [{ name: FERRIES[f.id]!, geometry: f.geometry }] : [],
  ),
  ...UNMAPPED,
];
for (const f of crossings) {
  const name = f.name;
  const pts = f.geometry.map(at);
  const a = landing(pts[0]!);
  const b = landing(pts[pts.length - 1]!);
  const len = f.geometry.slice(1).reduce((s, q, i) => s + km(f.geometry[i]!, q), 0);
  log(
    'ferry',
    name,
    `${len.toFixed(1)} km, ends`,
    (a[0] * 0.49).toFixed(1),
    (b[0] * 0.49).toFixed(1),
    'km from a main road',
  );
  road.edges.push({
    a: a[1],
    b: b[1],
    cls: FERRY + ferryNames.length * 10,
    km: len,
    pts: [road.nodes[a[1]]!, ...pts, road.nodes[b[1]]!],
  });
  ferryNames.push(name);
}
road = bridge(road, { minKm: 12, gapKm: 3.5, unitKm: UNIT, cls: LINK, drop: true, log });
{
  const c = components(road);
  road.edges = road.edges.filter((e) => c.of.get(e.a) === 0);
  road = contract(road);
}
log(
  'roads',
  usedNodes(road).length,
  'junctions',
  road.edges.length,
  'links',
  sum(road.edges),
  'km',
);

/* ---------- railways ---------- */
const railEls = osm('rail');
const GAUGE: Record<string, number> = { '1000': 1, '1676': 2, '1000;1676': 3, '1676;1000': 3 };
const railWays: Way[] = railEls
  .filter(
    (e) =>
      e.type === 'way' && !['industrial', 'passing_loop', 'military'].includes(e.tags.usage ?? ''),
  )
  .map((w) => ({ pts: w.geometry, cls: GAUGE[w.tags.gauge ?? ''] ?? 0 }));
let rail = bridge(buildGraph(railWays, pr, 0.12), {
  minKm: 12,
  gapKm: 1.5,
  unitKm: UNIT,
  cls: 3,
  drop: false,
  log,
});
const bangla = /[\u0980-\u09ff]/;
const STATION_WORDS = new RegExp(
  '(রেলওয়ে|রেলওয়ে|রেল)?\\s*(স্টেশন|ষ্টেশন)|জংশন|জাংশন|Railway Station|Train Station|Rail Station|Station|Junction|Jn\\.?'.normalize(
    'NFC',
  ),
  'g',
);
const stationName = (t: Record<string, string>) => {
  const raw =
    [t['name:bn'], t.name].find((n) => n && bangla.test(n)) ?? t['name:en'] ?? t.name ?? '';
  return raw.normalize('NFC').replace(STATION_WORDS, ' ').replace(/\s+/g, ' ').trim();
};
interface Station {
  name: string;
  en: string;
  p: P;
  node: number;
}
const stations: Station[] = [];
for (const s of railEls.filter((e) => e.type === 'node' && e.tags.name)) {
  const p = at(s);
  // Closest spot on each track, between its points too: long straights have few points.
  const near = rail.edges
    .map((e, i) => {
      let d = Infinity;
      let k = 0;
      let on: P = p;
      for (let j = 1; j < e.pts.length; j++) {
        const [ax, ay] = e.pts[j - 1]!;
        const dx = e.pts[j]![0] - ax;
        const dy = e.pts[j]![1] - ay;
        const f = Math.max(
          0,
          Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy || 1)),
        );
        const x = Math.hypot(ax + f * dx - p[0], ay + f * dy - p[1]);
        if (x < d) {
          d = x;
          k = j;
          on = [ax + f * dx, ay + f * dy];
        }
      }
      return { i, d, k, on };
    })
    .filter((x) => x.d < 0.6)
    .sort((a, b) => a.d - b.d);
  if (!near.length) continue;
  const node = rail.nodes.length;
  rail.nodes.push(p);
  const drop = new Set<number>();
  for (const { i, d, k, on } of near) {
    if (d > near[0]!.d + 0.2) continue;
    const e = { ...rail.edges[i]!, pts: rail.edges[i]!.pts.slice() };
    e.pts.splice(k, 0, on);
    drop.add(i);
    const cut = (from: number, to: number, a: number, b: number) => {
      const pts = e.pts.slice(from, to + 1);
      if (pts.length < 2) return;
      let part = 0;
      let all = 0;
      for (let j = 1; j < e.pts.length; j++) {
        const L = Math.hypot(e.pts[j]![0] - e.pts[j - 1]![0], e.pts[j]![1] - e.pts[j - 1]![1]);
        all += L;
        if (j > from && j <= to) part += L;
      }
      rail.edges.push({ a, b, cls: e.cls, km: (e.km * part) / (all || 1), pts });
    };
    cut(0, k, e.a, node);
    cut(k, e.pts.length - 1, node, e.b);
  }
  rail.edges = rail.edges.filter((_, i) => !drop.has(i));
  stations.push({
    name: stationName(s.tags),
    en: (s.tags['name:en'] ?? s.tags.name ?? '').toLowerCase(),
    p,
    node,
  });
}
{
  const c = components(rail);
  log('rail parts', c.km.slice(0, 8).map(Math.round));
  rail = contract(rail, new Set(stations.map((s) => s.node)), true);
  const c2 = components(rail);
  rail.edges = rail.edges.filter((e) => (c2.km[c2.of.get(e.a)!] ?? 0) > 12);
}
const railNodes = new Set(usedNodes(rail));
const live = stations.filter((s) => railNodes.has(s.node));
log(
  'rail',
  railNodes.size,
  'nodes',
  rail.edges.length,
  'links',
  sum(rail.edges),
  'km;',
  live.length,
  'stations;',
  live.filter((s) => !bangla.test(s.name)).length,
  'without a Bangla name',
);

// The station a district town is known by: its name is in the station's name, or it is the well-known one.
const KNOWN: Record<string, string> = { '26': 'কমলাপুর' };
const plain = (t: string) => norm(t).replace(/[^\u0980-\u09ff]/g, '');
const mainStation: Record<string, number> = {};
districts.forEach((d) => {
  const t = towns.find((x) => x.id === d.id)!;
  const want = plain(KNOWN[d.id] ?? d.name.bn);
  const hit = live
    .map((s, i) => ({
      i,
      name: plain(s.name),
      en: s.en,
      d: Math.hypot(s.p[0] - t.p[0], s.p[1] - t.p[1]) * UNIT,
    }))
    .filter(
      (x) => x.d < 14 && (x.name.startsWith(want) || x.en.startsWith(d.name.en.toLowerCase())),
    )
    .sort((a, b) => a.name.length - b.name.length || a.d - b.d)[0];
  if (hit) mainStation[d.id] = hit.i;
});
log('district towns with a station of their own name:', Object.keys(mainStation).length);

/* ---------- launch routes from Dhaka ---------- */
// Which routes run: The Business Standard, 8 March 2025. The course follows OSM ferry lines and river centre lines.
const GHAT: Record<string, { name: string; lat: number; lon: number; district: string }> = {
  dhaka: { name: 'সদরঘাট', lat: 23.7048, lon: 90.4135, district: '26' },
  chandpur: { name: 'চাঁদপুর ঘাট', lat: 23.2325, lon: 90.6395, district: '13' },
  barishal: { name: 'বরিশাল ঘাট', lat: 22.7005, lon: 90.3755, district: '06' },
  bhola: { name: 'ইলিশা ঘাট', lat: 22.783, lon: 90.648, district: '09' },
  patuakhali: { name: 'পটুয়াখালী ঘাট', lat: 22.3625, lon: 90.3355, district: '78' },
  hatiya: { name: 'হাতিয়া ঘাট', lat: 22.3465, lon: 91.0395, district: '75' },
};
const inSouth = (w: { geometry: LatLon[] }) =>
  w.geometry.some((p) => p.lat < 23.95 && p.lat > 21.9 && p.lon > 89.9 && p.lon < 91.3);
const riverWays: Way[] = [
  ...osm('rivers').filter(inSouth),
  // Small channels only near Patuakhali and Barguna, where the long river lines stop short;
  // further north they would invent a shortcut the launches don't take.
  ...osm('southrivers').filter((w) => w.geometry.every((p) => p.lat < 22.62)),
].map((w) => ({ pts: w.geometry, cls: 1 }));
const lineWays: Way[] = osm('ferry').flatMap((f): Way[] =>
  f.type === 'way' && f.geometry.length > 1 && inSouth(f) ? [{ pts: f.geometry, cls: 0 }] : [],
);
const water = buildGraph([...riverWays, ...lineWays], pr, 0.9);
const wc = components(water);
const ends: Record<string, P> = {};
const launches: { from: string; to: string; km: number; pts: P[] }[] = [];
// Barguna is left out: its launch is reported to sail every other day only (tbsnews.net/node/1087601, not read in full)
// and goes by Jhalokati and the Bishkhali, a course the mapped lines don't give.
for (const to of ['chandpur', 'barishal', 'bhola', 'patuakhali', 'hatiya']) {
  const a = nearest(water, at(GHAT.dhaka!), (n) => wc.of.get(n) === 0);
  const b = nearest(water, at(GHAT[to]!), (n) => wc.of.get(n) === 0);
  const r = path(water, a[1], b[1], (e) => e.km * (e.cls === 0 ? 0.55 : 1));
  if (!r) {
    log('launch', to, 'no water path');
    continue;
  }
  const pts = [at(GHAT.dhaka!)].concat(
    r.edges.flatMap(({ e, back }) => (back ? e.pts.slice().reverse() : e.pts)),
    [at(GHAT[to]!)],
  );
  const len = pts
    .slice(1)
    .reduce((s, q, i) => s + Math.hypot(q[0] - pts[i]![0], q[1] - pts[i]![1]) * UNIT, 0);
  log(
    'launch Dhaka to',
    to,
    Math.round(len),
    'km, on mapped ferry lines',
    Math.round((100 * r.edges.filter((x) => x.e.cls === 0).reduce((s, x) => s + x.e.km, 0)) / len) +
      '%',
    'ends',
    (a[0] * 0.49).toFixed(1),
    (b[0] * 0.49).toFixed(1),
  );
  // Ilisha lies on open river 9 km below the last mapped junction: a straight course is right there.
  if (b[0] * 0.49 > 1 && to !== 'bhola') ends[to] = water.nodes[b[1]]!; // the mapped water ends short of the town: use its end
  launches.push({ from: 'dhaka', to, km: len, pts: ends[to] ? pts.slice(0, -1) : pts });
}

/* ---------- write the network ---------- */
const pack = (g: Graph, tol: number) => {
  const ids = [...new Set(g.edges.flatMap((e) => [e.a, e.b]))];
  const re = new Map(ids.map((n, i) => [n, i]));
  return {
    re,
    n: ids.length,
    a: g.edges.map((e) => re.get(e.a)!),
    b: g.edges.map((e) => re.get(e.b)!),
    c: g.edges.map((e) => e.cls % 10),
    d: g.edges.map((e) => Math.round(e.km * 10)),
    g: g.edges.map((e) => encode(simplify(e.pts, tol))),
  };
};
const { re: roadIx, ...roads } = pack(road, 0.07);
log('road nodes in the file', roadIx.size);
const { re: railIx, ...rails } = pack(rail, 0.07);
const round = (p: P) => p.map((v) => Math.round(v * Q) / Q);
mkdirSync('public/geo', { recursive: true });
const travel = {
  v: 1,
  q: Q,
  source: 'OpenStreetMap contributors, ODbL 1.0',
  built: '2026-12-29',
  towns: Object.fromEntries(towns.map((t) => [t.id, round(t.p)])),
  road: {
    ...roads,
    ferries: Object.fromEntries(
      road.edges.flatMap((e, i) =>
        e.cls >= FERRY && e.cls % 10 === FERRY ? [[i, ferryNames[(e.cls - FERRY) / 10]!]] : [],
      ),
    ),
  },
  rail: {
    ...rails,
    main: mainStation,
    stations: live.map((s) => [railIx.get(s.node)!, s.name, ...round(s.p)]),
  },
  launch: {
    ghats: Object.fromEntries(
      Object.entries(GHAT).map(([k, g]) => [
        k,
        { name: g.name, district: g.district, p: round(ends[k] ?? at(g)) },
      ]),
    ),
    routes: launches.map((l) => ({
      from: l.from,
      to: l.to,
      d: Math.round(l.km * 10),
      g: encode(simplify(l.pts, 0.12)),
    })),
  },
};
const text = JSON.stringify(travel);
log(
  'travel',
  (text.length / 1024).toFixed(0),
  'KB,',
  (gzipSync(text).length / 1024).toFixed(0),
  'KB gzipped',
);
writeFileSync('public/geo/travel.json', text);

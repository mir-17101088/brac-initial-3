// Builds the water and forest files from the OpenStreetMap extracts (fetch.mjs water forest rivers):
//   public/geo/water.json    the great rivers and lakes, for the country view, and the rivers' names
//   public/geo/base.json     all wider water and the forests, loaded when the map is close
// Run: node data-pipeline/travel/water.ts      Data © OpenStreetMap contributors, ODbL 1.0.
//
// The great rivers are kept apart (`great`), joined into one shape without inner seams: on the map
// the land ends at their banks, so a district's colour, picture and border stop there too.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import mapshaper from 'mapshaper';
import { area, encode, project, simplify, Q, type P, type Projection } from './geom.ts';
import type { LatLon } from './graph.ts';

interface Osm {
  type: 'way' | 'relation';
  id: number;
  geometry?: (LatLon | null)[];
  members?: { type: string; role: string; geometry?: (LatLon | null)[] }[];
  tags: Record<string, string>;
}
const osm = (n: string) =>
  (JSON.parse(readFileSync(`.cache/osm/${n}.json`, 'utf8')) as { elements: Osm[] }).elements;
const { projection: pr } = JSON.parse(
  readFileSync('data-pipeline/out/geo/national.json', 'utf8'),
) as {
  projection: Projection;
};
const at = (p: LatLon): P => project(pr, p.lon, p.lat);
const lineOf = (g: (LatLon | null)[] = []) => g.filter((p): p is LatLon => !!p).map(at);

/* ---------- OpenStreetMap areas to polygons ---------- */
/** Outlines arrive in pieces: chain them end to end into closed rings. Loose ends are dropped. */
function join(parts: P[][]): P[][] {
  const k = (p: P) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`;
  const open = parts.filter((p) => p.length > 1);
  const out: P[][] = [];
  while (open.length) {
    let ring = open.pop()!;
    for (let moved = true; moved && k(ring[0]!) !== k(ring[ring.length - 1]!);) {
      moved = false;
      for (let i = 0; i < open.length; i++) {
        const o = open[i]!;
        const end = k(ring[ring.length - 1]!);
        if (k(o[0]!) === end) ring = ring.concat(o.slice(1));
        else if (k(o[o.length - 1]!) === end) ring = ring.concat(o.slice(0, -1).reverse());
        else continue;
        open.splice(i, 1);
        moved = true;
        break;
      }
    }
    if (ring.length > 3 && k(ring[0]!) === k(ring[ring.length - 1]!)) out.push(ring);
  }
  return out;
}
const inRing = (r: P[], [x, y]: P) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[i]!;
    const [bx, by] = r[j]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c;
  }
  return c;
};
type Poly = P[][];
function polysOf(e: Osm): Poly[] {
  if (e.type === 'way') return join([lineOf(e.geometry)]).map((r) => [r]);
  const of = (inner: boolean) =>
    join(
      (e.members ?? [])
        .filter((m) => m.type === 'way' && (m.role === 'inner') === inner)
        .map((m) => lineOf(m.geometry)),
    );
  const polys = of(false).map((r): Poly => [r]);
  for (const hole of of(true)) {
    const home = polys
      .filter((p) => inRing(p[0]!, hole[0]!))
      .sort((a, b) => area(a[0]!) - area(b[0]!))[0];
    home?.push(hole);
  }
  return polys;
}
const around = (r: P[]) =>
  r.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - r[i]![0], p[1] - r[i]![1]), 0);
const size = (p: Poly) => area(p[0]!) - p.slice(1).reduce((s, r) => s + area(r), 0);
/** Mean width of a river's channels: a long shape is about half its rim times its width. */
const widthOf = (ps: Poly[]) =>
  (2 * ps.reduce((s, p) => s + size(p), 0)) /
  (ps.reduce((s, p) => s + p.reduce((t, r) => t + around(r), 0), 0) || 1);

/* ---------- which water is a great river ---------- */
const UNIT = 0.489; // km
const GREAT = { wide: 0.5 / UNIT, area: 12 / UNIT ** 2 };
const still = /^(lake|reservoir|basin|pond|oxbow|wastewater|lagoon)$/;
const water = osm('water').map((e) => {
  const polys = polysOf(e);
  const river =
    !still.test(e.tags.water ?? '') &&
    !/haor|beel|bil$|lake/i.test(e.tags['name:en'] ?? e.tags.name ?? '');
  const total = polys.reduce((s, p) => s + size(p), 0);
  return { e, polys, great: river && total > GREAT.area && widthOf(polys) > GREAT.wide };
});
const features = (list: { polys: Poly[]; great?: boolean }[]) =>
  JSON.stringify({
    type: 'FeatureCollection',
    features: list.flatMap((x) =>
      x.polys.map((p) => ({
        type: 'Feature',
        properties: { great: x.great ? 1 : 0 },
        geometry: { type: 'Polygon', coordinates: p },
      })),
    ),
  });
const run = async (commands: string, input: Record<string, string>) => {
  const out = await mapshaper.applyCommands(commands, input);
  const polys = (name: string): Poly[] => {
    const { features: fs = [], geometries = [] } = JSON.parse(String(out[`${name}.json`])) as {
      features?: { geometry: Geo | null }[];
      geometries?: Geo[];
    };
    return [...fs.map((f) => f.geometry), ...geometries].flatMap((g) =>
      !g ? [] : g.type === 'Polygon' ? [g.coordinates as Poly] : (g.coordinates as Poly[]),
    );
  };
  return polys;
};
interface Geo {
  type: 'Polygon' | 'MultiPolygon';
  coordinates: Poly | Poly[];
}
const cut = await run(
  '-i w.json name=w -filter "great==1" + name=a -dissolve2 target=a -filter "great==0" target=w -dissolve2 target=w ' +
    '-erase a target=w -o target=* format=geojson',
  { 'w.json': features(water) },
);
const woods = await run('-i f.json name=f -dissolve2 -o format=geojson', {
  'f.json': features(osm('forest').map((e) => ({ polys: polysOf(e) }))),
});
const great = cut('a');
const small = cut('w');
const forest = woods('f');

/** Encoded polygons; rings smaller than `min` (map units squared) are left out. */
const level = (ps: Poly[], tol: number, min: number, hole = min) =>
  ps
    .filter((p) => area(p[0]!) > min)
    .map((p) =>
      p
        .filter((r, i) => !i || area(r) > hole)
        .map((r) => {
          // A closed ring starts and ends at one point: simplify its two halves.
          const half = Math.floor(r.length / 2);
          return [
            ...simplify(r.slice(0, half + 1), tol),
            ...simplify(r.slice(half), tol).slice(1, -1),
          ];
        })
        .filter((r) => r.length > 2)
        .map(encode),
    )
    .filter((p) => p.length);

/* ---------- names, and the smaller rivers as hairlines for the country view ---------- */
/** Name in OpenStreetMap, width of the line (0: its real outline is drawn), name and where it stands. */
const RIVERS: [match: RegExp, width: number, name?: string, on?: number, size?: number][] = [
  [/^Padma/, 0, 'পদ্মা', 82854640, 7],
  [/^Jamuna River/, 0, 'যমুনা', 232252697, 8],
  [/^Meghna River/, 0, 'মেঘনা', 630320743, 9],
  [/^Brahmaputra$/, 0, 'ব্রহ্মপুত্র', 232252698, 7],
  [/^Teesta/, 0, 'তিস্তা', 630325518, 1.6],
  [/^Surma/, 0.5, 'সুরমা', 45425042, 1],
  [/^Kushiyara/, 0.5, 'কুশিয়ারা', 45425290, 1],
  [/^Karnaphuli/, 0.5, 'কর্ণফুলী', 30668856, 1.6],
  [/^Arial Kha/, 0.5, 'আড়িয়াল খাঁ', 716026823, 1.4],
  [/^(Gorai-Madhumati|Madhumoti)/, 0.5, 'মধুমতী', 288288169, 1],
  [/^Sangu/, 0.4, 'সাঙ্গু', 126408661, 0.8],
  [
    /^(Dhaleshwari|Buriganga|Dharla|Brahmaputra River|Old Brahmaputra|Bhairab|Atrai|Karatoya|Matamuhuri|Feni River)/,
    0.4,
  ],
];
const byWidth = new Map<number, P[][]>();
const names: { s: string; x: number; y: number; a: number; w: number }[] = [];
for (const w of osm('rivers')) {
  const tag = w.tags['name:en'] ?? w.tags.name ?? '';
  const known = RIVERS.find(([m]) => m.test(tag));
  const line = lineOf(w.geometry);
  if (!known || line.length < 2) continue;
  const [, width, name, on, sizeOfName] = known;
  if (width) byWidth.set(width, [...(byWidth.get(width) ?? []), line]);
  if (on !== w.id || !name) continue;
  // The name sits half way along, turned with the river but never upside down.
  const m = line[Math.floor(line.length / 2)]!;
  const near = line.filter((q) => Math.hypot(q[0] - m[0], q[1] - m[1]) < 16);
  const [p0, p1] = [near[0]!, near[near.length - 1]!];
  let a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
  if (Math.abs(a) > Math.PI / 2) a -= Math.sign(a) * Math.PI;
  names.push({
    s: name,
    x: Math.round((p0[0] + p1[0]) / 2),
    y: Math.round((p0[1] + p1[1]) / 2),
    a: Math.round(a * 100) / 100,
    w: sizeOfName!,
  });
}
const rivers = Array.from(byWidth, ([w, lines]) => ({
  w,
  g: lines.map((l) => encode(simplify(l, 0.25))),
})).sort((x, y) => y.w - x.w);

/* ---------- write ---------- */
/** From afar only big lakes and broad rivers have a width; the thin ones are lines. */
const broad = small.filter((p) => widthOf([p]) > 0.8 || size(p) > 160);
const head = { v: 2, q: Q, source: 'OpenStreetMap contributors, ODbL 1.0' };
const files = {
  water: {
    ...head,
    great: level(great, 0.4, 3, 3),
    water: level(broad, 0.7, 12, 20),
    rivers,
    names,
  },
  base: {
    ...head,
    great: level(great, 0.18, 1, 1),
    near: level(small, 0.25, 3, 2),
    forest: level(forest, 0.5, 12, 12),
  },
};
const corners = (ps: string[][]) => ps.flat().join('').length;
for (const [name, data] of Object.entries(files)) {
  const text = JSON.stringify(data);
  writeFileSync(`public/geo/${name}.json`, text);
  const kb = (n: number) => `${(n / 1024).toFixed(0)} KB`;
  console.log(
    name,
    kb(text.length),
    kb(gzipSync(text).length),
    'gzipped; great:',
    data.great.length,
    'shapes,',
    kb(corners(data.great)),
    'other water:',
    kb(corners('near' in data ? data.near : data.water)),
    'forest:',
    kb(corners('forest' in data ? data.forest : [])),
  );
}
console.log(
  'great rivers:',
  water
    .filter((w) => w.great)
    .map((w) => w.e.id)
    .join(' '),
);

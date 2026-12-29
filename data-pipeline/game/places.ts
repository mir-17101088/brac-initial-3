// What our own data says about each of the 64 districts, in the form the clue templates ask it:
// borders and area from the outlines, distances from the town positions and the road map, centres
// and upazilas from BRAC's lists. Nothing here is written by hand.
import { readFileSync } from 'node:fs';
import type { Schema } from '../../src/api/types.ts';
import {
  decodeLine,
  KM_PER_UNIT,
  readNetwork,
  toLatLon,
  type TravelFile,
} from '../../src/lib/travel/index.ts';
import { playableUpazilas } from '../../src/lib/game/upazilas.ts';
import { inside, rings, type Ring } from '../../src/ui/atlas/geometry.ts';

export type Atlas = Schema<'Atlas'>;
export type AdminAreas = Schema<'AdminAreas'>;

export const DIRECTIONS = [
  'উত্তর',
  'উত্তর-পূর্ব',
  'পূর্ব',
  'দক্ষিণ-পূর্ব',
  'দক্ষিণ',
  'দক্ষিণ-পশ্চিম',
  'পশ্চিম',
  'উত্তর-পশ্চিম',
] as const;

export interface PlaceFacts {
  id: string;
  slug: string;
  name: string;
  division: { id: string; name: string };
  /** Districts that share a border of 3 km or more (a corner is not a border). */
  neighbours: string[];
  /** Two neighbours meet in no more than a corner somewhere: how many it has is open to argument. */
  cornered: boolean;
  /** Bangla names of upazilas that belong to this district alone. */
  upazilas: string[];
  /** Null where the source mixes in city thanas. */
  upazilaCount: number | null;
  points: Readonly<Record<string, number>>;
  total: number;
  landscapes: string[];
  /** Kilometres of border with another country. */
  border: number;
  /** Square kilometres, measured on the outline. */
  area: number;
  /** Rivers that run along or through it. */
  rivers: River[];
  /** Rivers it may or may not touch, depending on who draws the map: neither clue may be given. */
  doubt: River[];
  /** Kilometres of railway inside; null where a line is closed or still being built. */
  rail: number | null;
  /** The outermost points of its outline, in map units (y grows southwards). */
  reach: { north: number; south: number; west: number; east: number };
  /** The straight line from Dhaka's town centre; null for Dhaka itself. */
  fromDhaka: { km: number; bearing: number } | null;
}

const ROOT = new URL('../../', import.meta.url);
export const readJson = <T>(file: string): T =>
  JSON.parse(readFileSync(new URL(file, ROOT), 'utf8')) as T;

const DHAKA = '26';
const RAD = Math.PI / 180;

function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const s =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(s));
}
function bearing(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dx = (b.lon - a.lon) * Math.cos(((a.lat + b.lat) / 2) * RAD);
  return (Math.atan2(dx, b.lat - a.lat) / RAD + 360) % 360;
}
/** Which of the eight directions, and how far off its middle (0 to 22.5 degrees). */
export function directionOf(deg: number): { i: number; off: number } {
  const i = Math.round(deg / 45) % 8;
  const off = Math.abs(((deg - i * 45 + 540) % 360) - 180);
  return { i, off };
}

/** The Bay of Bengal as src/ui/atlas/paint.ts has it: an outline that ends in here meets the sea. */
const SHORE = [
  229, 1156, 134, 1179, 29, 1168, -97, 1190, -201, 1258, -222, 1392, -411, 1571, -1041, 2080, -9000,
  6000, -9000, 9000, 9000, 9000, 1330, 2409, 1309, 1860, 1141, 1616, 1047, 1504, 984, 1437, 917,
  1361, 878, 1250, 845, 1110, 800, 1000, 765, 885, 690, 860, 620, 760, 560, 690, 440, 830, 370, 920,
  270, 1000,
];
const bay: Ring = SHORE.filter((_, i) => i % 2 === 0).map((x, i) => [x, SHORE[2 * i + 1]!]);

function areaOf(r: Ring): number {
  const units = Math.abs(
    r.reduce((s, p, i) => {
      const q = r[(i + 1) % r.length]!;
      return s + p[0] * q[1] - q[0] * p[1];
    }, 0) / 2,
  );
  // Web mercator stretches the north a little: KM_PER_UNIT holds at Dhaka's latitude.
  const [lat] = toLatLon(r[0]![0], r[0]![1]);
  return units * (KM_PER_UNIT * (Math.cos(lat * RAD) / Math.cos(23.7 * RAD))) ** 2;
}

/**
 * Kilometres. A shorter shared line is a corner, not a border, and up to `sure` people may disagree; a
 * shorter outer line is a flaw in the outlines.
 */
const BORDER = { inside: 3, sure: 6, abroad: 20 };

/** Lengths in kilometres: what each district shares with every other one, and with other countries. */
function borders(atlas: Atlas): {
  with: Map<string, Map<string, number>>;
  abroad: Map<string, number>;
} {
  const owners = new Map<string, { ids: string[]; a: Ring[number]; b: Ring[number] }>();
  for (const d of atlas.districts)
    for (const r of rings(d.outline))
      r.forEach((a, i) => {
        const b = r[(i + 1) % r.length]!;
        const key = [a.join(), b.join()].sort().join(' ');
        const edge = owners.get(key);
        if (edge) edge.ids.push(d.id);
        else if (a[0] !== b[0] || a[1] !== b[1]) owners.set(key, { ids: [d.id], a, b });
      });
  const shared = new Map(atlas.districts.map((d) => [d.id, new Map<string, number>()]));
  const abroad = new Map<string, number>();
  owners.forEach(({ ids, a, b }) => {
    const length = Math.hypot(a[0] - b[0], a[1] - b[1]) * KM_PER_UNIT;
    if (ids.length === 1) {
      if (inside(bay, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) return;
      abroad.set(ids[0]!, (abroad.get(ids[0]!) ?? 0) + length);
      return;
    }
    ids.forEach((x) =>
      ids.forEach((y) => {
        const mine = shared.get(x)!;
        if (x !== y) mine.set(y, (mine.get(y) ?? 0) + length);
      }),
    );
  });
  return { with: shared, abroad };
}

export const RIVERS = {
  jamuna: 'যমুনা',
  padma: 'পদ্মা',
  meghna: 'মেঘনা',
  teesta: 'তিস্তা',
} as const;
export type River = keyof typeof RIVERS;
/**
 * The map file holds the great rivers as shapes without names. Their names change at known places: the
 * Teesta mouth near Chilmari, the meeting with the Padma below Aricha, the one with the Meghna at Chandpur.
 */
function riverAt(lat: number, lon: number): River | null {
  if (lat > 25.5) return lon < 89.62 ? 'teesta' : null;
  if (lat > 23.86 && lon > 89.55 && lon < 90 && !(lat < 23.95 && lon < 89.7)) return 'jamuna';
  if (lat > 23.25 && lat < 24.7 && lon < 90.55 && !(lat > 24.55 && lon > 88.3)) return 'padma';
  return lat > 22.3 && lat < 24.3 && lon > 90.6 && lon < 91.1 ? 'meghna' : null;
}
/** Kurigram's stretch is still the Brahmaputra; at the meetings and in the estuary names overlap. */
const DOUBT: Record<River, readonly string[]> = {
  jamuna: ['49', '82'],
  padma: ['13', '67'],
  meghna: ['15', '36', '59', '78', '86'],
  teesta: [],
};
/** Sunamganj's line is closed; Magura and Shariatpur get theirs with the Padma bridge. */
const RAIL_DOUBT = ['55', '86', '90'];
/** Fewer kilometres of river than this may be a flaw in the outlines. */
const RIVER_KM = 15;

/** Cuts a line into short pieces and tells the middle and the length (km) of each. */
function eachPiece(
  line: Ring,
  closed: boolean,
  tell: (x: number, y: number, km: number) => void,
): void {
  for (let i = closed ? 0 : 1; i < line.length; i++) {
    const [a, b] = [line[(i || line.length) - 1]!, line[i]!];
    const units = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const n = Math.max(1, Math.ceil(units / 2));
    for (let k = 0.5; k < n; k++)
      tell(
        a[0] + ((b[0] - a[0]) * k) / n,
        a[1] + ((b[1] - a[1]) * k) / n,
        (units / n) * KM_PER_UNIT,
      );
  }
}
const pairs = (flat: Float32Array): Ring =>
  Array.from({ length: flat.length / 2 }, (_, i): [number, number] => [
    flat[2 * i]!,
    flat[2 * i + 1]!,
  ]);

/** Kilometres of each river along the outline (a border often runs down the middle) and of banks inside. */
function riverLengths(outline: readonly Ring[], great: readonly Ring[]): Map<River, number> {
  const out = new Map<River, number>();
  const add = (x: number, y: number, length: number) => {
    const [lat, lon] = toLatLon(x, y);
    const r = riverAt(lat, lon);
    if (r) out.set(r, (out.get(r) ?? 0) + length);
  };
  outline.forEach((ring) =>
    eachPiece(
      ring,
      true,
      (x, y, length) => great.some((g) => inside(g, x, y)) && add(x, y, length),
    ),
  );
  great.forEach((g) =>
    eachPiece(g, true, (x, y, length) => outline.some((r) => inside(r, x, y)) && add(x, y, length)),
  );
  return out;
}

export function readPlaces(): PlaceFacts[] {
  const atlas = readJson<Atlas>('mocks/fixtures/atlas/atlas.json');
  const areas = readJson<AdminAreas>('mocks/fixtures/admin-areas.json');
  const net = readNetwork(readJson<TravelFile>('public/geo/travel.json'));
  const water = readJson<{ q: number; great: string[][] }>('public/geo/water.json');
  const great = water.great.map((shape) => pairs(decodeLine(shape[0]!, water.q)));
  const line = borders(atlas);
  const upazilas = playableUpazilas(areas.upazilas, atlas.districts);
  const town = (id: string) => {
    const [lat, lon] = toLatLon(net.towns[id]![0], net.towns[id]![1]);
    return { lat, lon };
  };
  return atlas.districts.map((d): PlaceFacts => {
    const division = atlas.divisions.find((v) => v.id === d.division_id)!;
    const abroad = line.abroad.get(d.id) ?? 0;
    const shared = line.with.get(d.id)!;
    const outline = rings(d.outline);
    const water = riverLengths(outline, great);
    const xs = outline.flat().map((p) => p[0]);
    const ys = outline.flat().map((p) => p[1]);
    let rail = 0;
    net.rail.lines.forEach((l) =>
      eachPiece(pairs(l), false, (x, y, length) => {
        if (outline.some((r) => inside(r, x, y))) rail += length;
      }),
    );
    return {
      id: d.id,
      slug: d.slug,
      name: d.name,
      division: { id: division.id, name: division.name },
      neighbours: d.neighbours.filter((n) => (shared.get(n) ?? 0) >= BORDER.inside),
      cornered: [...shared.values()].some((length) => length < BORDER.sure),
      upazilas: upazilas.get(d.id)!,
      upazilaCount: d.upazila_count,
      points: d.points_by_type,
      total: d.point_total,
      landscapes: atlas.landscapes.filter((l) => l.district_ids.includes(d.id)).map((l) => l.id),
      border: abroad >= BORDER.abroad ? Math.round(abroad) : 0,
      area: Math.round(outline.reduce((s, r) => s + areaOf(r), 0)),
      rivers: [...water]
        .filter(([r, length]) => length >= RIVER_KM && !DOUBT[r].includes(d.id))
        .map(([r]) => r),
      doubt: (Object.keys(RIVERS) as River[]).filter(
        (r) => DOUBT[r].includes(d.id) || ((water.get(r) ?? 0) > 0 && water.get(r)! < RIVER_KM),
      ),
      rail: RAIL_DOUBT.includes(d.id) ? null : Math.round(rail),
      reach: {
        north: Math.min(...ys),
        south: Math.max(...ys),
        west: Math.min(...xs),
        east: Math.max(...xs),
      },
      fromDhaka:
        d.id === DHAKA
          ? null
          : { km: km(town(DHAKA), town(d.id)), bearing: bearing(town(DHAKA), town(d.id)) },
    };
  });
}

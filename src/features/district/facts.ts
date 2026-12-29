// True lines about any district, worked out from the data every district has. A line is left out
// when the data can't settle it (equal numbers, offices without an area), and none of them tells a
// district that it comes last.
import type { Atlas, AtlasDistrict } from '../../api/index.ts';
import { bn, count } from '../../lib/format/index.ts';
import { KM_PER_UNIT } from '../../lib/travel/index.ts';
import { boxOf, rings, type Box } from '../../ui/atlas/geometry.ts';
import type { MapPoint } from '../../ui/atlas/types.ts';

/** What a landscape means for the district; the source stands with the list it is on (Atlas.landscapes). */
const LAND: Record<string, { name: string; text: string }> = {
  haor: { name: 'হাওরের জেলা', text: 'বর্ষায় ডুবে থাকে, শীতে জেগে ওঠে ধানের মাঠ।' },
  coast: {
    name: 'উপকূলের জেলা',
    text: 'জোয়ার, লবণাক্ততা আর ঘূর্ণিঝড়ের প্রভাব পড়ে এই জেলায়।',
  },
  hills: { name: 'পাহাড়ের জেলা', text: 'পার্বত্য চট্টগ্রামের তিন জেলার একটি।' },
};
/** Box side, which end of it, and the words for that end. */
const SIDES = [
  [1, -1, 'উত্তর'],
  [3, 1, 'দক্ষিণ'],
  [2, 1, 'পূর্ব'],
  [0, -1, 'পশ্চিম'],
] as const;
/** Outlines are simplified: a lead of less than about 4 km settles nothing. */
const CLEAR = 4 / KM_PER_UNIT;
/**
 * Named places on which both of BRAC's office lists agree. Schools, clinics and legal help are left
 * out: BRAC has more of them than the list. So are Ayesha Abed Foundation (one centre is in Habiganj
 * in one list, in Sylhet in the other) and BCDM (two entries, one address).
 */
const PLACES = ['blc', 'aarong'];

const boxes = new WeakMap<AtlasDistrict, Box>();
function boxFor(d: AtlasDistrict): Box {
  let b = boxes.get(d);
  if (!b) boxes.set(d, (b = boxOf(rings(d.outline))));
  return b;
}
/** The end of the list this district marks, "উত্তর" for the northernmost; undefined if none. */
function edgeOf(d: AtlasDistrict, list: readonly AtlasDistrict[]): string | undefined {
  const others = list.filter((x) => x.id !== d.id);
  if (others.length < 3) return undefined;
  return SIDES.find(([side, sign]) =>
    others.every((x) => sign * (boxFor(d)[side] - boxFor(x)[side]) >= CLEAR),
  )?.[2];
}
export const listed = (names: readonly string[]) =>
  names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} ও ${names[names.length - 1]!}`;

const divisionOf = (d: AtlasDistrict, atlas: Atlas) =>
  atlas.divisions.find((v) => v.id === d.division_id)?.name ?? '';
const peersOf = (d: AtlasDistrict, atlas: Atlas) =>
  atlas.districts.filter((x) => x.division_id === d.division_id);

/** Haor, coast or hills; undefined for the other districts. */
export function landOf(d: AtlasDistrict, atlas: Atlas) {
  const list = atlas.landscapes.find((l) => LAND[l.id] && l.district_ids.includes(d.id));
  return list && { ...LAND[list.id]!, source: list.source };
}

/** Where it lies: "পাহাড়ের জেলা, দেশের সবচেয়ে পূর্বে।" */
function placeOf(d: AtlasDistrict, atlas: Atlas): string | undefined {
  const land = landOf(d, atlas);
  const country = edgeOf(d, atlas.districts);
  const side = country ?? edgeOf(d, peersOf(d, atlas));
  const area = country ? 'দেশের' : `${divisionOf(d, atlas)} বিভাগের`;
  if (land) return `${land.name}${side ? `, ${area} সবচেয়ে ${side}ে` : ''}।`;
  return side && `${area} সবচেয়ে ${side}ের জেলা।`;
}

/** What BRAC has here and hardly anywhere else. */
function specialOf(d: AtlasDistrict, atlas: Atlas): string[] {
  const peers = peersOf(d, atlas);
  const has = (t: string) => (x: AtlasDistrict) => !!x.points_by_type[t];
  const types = atlas.point_types
    .filter((t) => PLACES.includes(t.id) && has(t.id)(d))
    .map((t) => ({ ...t, places: atlas.districts.filter(has(t.id)).length }))
    .sort((a, b) => a.places - b.places);
  const only = types.filter((t) => t.places > 1 && peers.filter(has(t.id)).length === 1);
  const rare = types.find((t) => t.places > 1 && !only.includes(t));
  return [
    ...(only.length
      ? [
          `${divisionOf(d, atlas)} বিভাগে ব্র্যাকের ${listed(only.map((t) => t.name))} আছে শুধু এই জেলায়।`,
        ]
      : []),
    ...(rare ? [`ব্র্যাকের ${rare.name} আছে দেশের ${bn(rare.places)} জেলায়, এটি তার একটি।`] : []),
  ];
}

/** Its place in a list by number of offices; undefined when another district has as many. */
const placeIn = (d: AtlasDistrict, list: readonly AtlasDistrict[]) =>
  list.some((x) => x.id !== d.id && x.point_total === d.point_total)
    ? undefined
    : 1 + list.filter((x) => x.point_total > d.point_total).length;

/** Only the top half is told. */
function rankOf(d: AtlasDistrict, atlas: Atlas): string | undefined {
  const peers = peersOf(d, atlas);
  const rank = placeIn(d, peers);
  if (!rank || rank > peers.length / 2) return undefined;
  return rank === 1
    ? `${divisionOf(d, atlas)} বিভাগে সবচেয়ে বেশি কেন্দ্র এই জেলায়।`
    : `কেন্দ্রের সংখ্যায় ${divisionOf(d, atlas)} বিভাগে ${bn(rank)} নম্বরে।`;
}

/** Without a regional office of its own: the district that has the nearest one. */
function regionalOf(
  d: AtlasDistrict,
  atlas: Atlas,
  points: readonly MapPoint[],
): string | undefined {
  const type = atlas.point_types.find((t) => t.id === 'ro');
  if (!type || d.points_by_type.ro) return undefined;
  const near = points
    .filter((p) => p.type === 'ro')
    .map((p) => ({
      at: p.district,
      far: Math.hypot(p.x - d.label[0]!, p.y - d.label[1]!) * KM_PER_UNIT,
    }))
    .sort((a, b) => a.far - b.far);
  const first = near[0];
  const second = near.find((p) => p.at !== first?.at);
  // Measured from the middle of the district, so a close call stays unsaid.
  if (!first || (second && second.far - first.far < 5)) return undefined;
  const name = atlas.districts.find((x) => x.id === first.at)?.name;
  return name && `সবচেয়ে কাছের ${type.name} ${name} জেলায়।`;
}

const WINDS = [
  'পূর্বে',
  'দক্ষিণ-পূর্বে',
  'দক্ষিণে',
  'দক্ষিণ-পশ্চিমে',
  'পশ্চিমে',
  'উত্তর-পশ্চিমে',
  'উত্তরে',
  'উত্তর-পূর্বে',
];
/** From my district: which way, and how far in a straight line. */
export function awayOf(d: AtlasDistrict, mine: AtlasDistrict | undefined): string | undefined {
  if (!mine || mine.id === d.id) return undefined;
  const dx = d.label[0]! - mine.label[0]!;
  const dy = d.label[1]! - mine.label[1]!; // grows southwards
  const wind = WINDS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]!;
  const km = Math.max(5, Math.round((Math.hypot(dx, dy) * KM_PER_UNIT) / 5) * 5);
  return `~${bn(km)} কিমি ${wind}`;
}

export interface About {
  /** The one line under the name. */
  line: string | undefined;
  facts: string[];
}
/** `upazilas` and `points` (the lights on the map) may arrive later: leave them empty until then. */
export function aboutDistrict(
  d: AtlasDistrict,
  atlas: Atlas,
  upazilas: readonly string[],
  points: readonly MapPoint[],
): About {
  const most = placeIn(d, atlas.districts) === 1;
  const own = [
    most ? 'দেশে সবচেয়ে বেশি ব্র্যাক কেন্দ্র এই জেলায়।' : undefined,
    placeOf(d, atlas),
    ...specialOf(d, atlas),
  ].filter(Boolean);
  // Nothing sets it apart: name its upazilas, as far as they fit in a sentence.
  if (!own.length && upazilas.length > 1 && upazilas.length < 8)
    own.push(`${listed(upazilas)} নিয়ে এই জেলা।`);
  const [line, ...rest] = [...own, most ? undefined : rankOf(d, atlas)].filter(
    (x): x is string => !!x,
  );
  const facts = [...rest, regionalOf(d, atlas, points)];
  return { line, facts: facts.filter((x): x is string => !!x).slice(0, 3) };
}

/**
 * What stands beside the number of offices: the upazilas and the division. `upazilas` is their number
 * without the areas of a city; the atlas has none for the eight districts with a big city.
 */
export function placeFor(
  d: AtlasDistrict,
  division: string | undefined,
  upazilas = d.upazila_count ?? 0,
): string {
  return [upazilas ? `${count(upazilas)} উপজেলা` : '', division ? `${division} বিভাগ` : '']
    .filter(Boolean)
    .join(', ');
}

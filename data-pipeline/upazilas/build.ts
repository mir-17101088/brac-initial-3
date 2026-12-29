// Which upazila every BRAC centre stands in, which upazilas touch each other, and the Bangla names
// that were still missing. The position decides, not the name in BRAC's list: the list is typed by
// hand and partly older than the newest upazilas. What BRAC should look at goes into the report.
//
//   node data-pipeline/upazilas/build.ts [--source <upazila.json>]
//
// Run it again whenever the list of centres changes. It writes
//   mocks/fixtures/atlas/centre-upazilas.json   upazila -> its centres (`upazila_id` in the contract)
//   public/geo/upazilas.json                    neighbours; only the upazila page loads it
//   mocks/fixtures/admin-areas.json             the Bangla names found here
//   data-pipeline/reports/upazilas.md           for BRAC
import path from 'node:path';
import { neighbours } from '../geo/build.ts';
import { arg, isMain } from '../lib/cli.ts';
import {
  distanceToPolygons,
  inBBox,
  labelPoint,
  pointInPolygons,
  type Position,
} from '../lib/geo.ts';
import { gzipBytes, kb, readJson, readText, writeText } from '../lib/io.ts';
import { FIXTURES_DIR, REPORTS_DIR, ROOT, SOURCES } from '../lib/paths.ts';
import { loadUpazilas, type UpazilaUnit } from '../lib/upazilas.ts';
import { BETTER, isOlder, meant, SUGGESTED } from './names.ts';

const FILE = {
  points: path.join(FIXTURES_DIR, 'atlas', 'service-points.json'),
  areas: path.join(FIXTURES_DIR, 'admin-areas.json'),
  centres: path.join(FIXTURES_DIR, 'atlas', 'centre-upazilas.json'),
  near: path.join(ROOT, 'public', 'geo', 'upazilas.json'),
  report: path.join(REPORTS_DIR, 'upazilas.md'),
};
/** A guessed position this far from the upazila BRAC names is the worse witness of the two. */
const FAR = 2000;
/** How wide the water round an island may be for the other shore to count as its neighbour. */
const ISLAND = 6000;

interface Centre {
  id: string;
  name: string;
  district_id: string;
  upazila: string;
  area: string | null;
  lat: number;
  lon: number;
  position: 'exact' | 'approximate' | 'unknown';
}
interface Areas {
  districts: { id: string; name: { bn: string; en: string } }[];
  upazilas: { id: string; district_id: string; name: { bn: string | null; en: string } }[];
}
/** Inside a city corporation: digits five and six of the GeoCode say which one, 00 is none. */
export const inCity = (id: string): boolean => id.slice(4, 6) !== '00';

export interface Placed {
  centre: Centre;
  /** Null when neither the position nor the list says where it is. */
  at: UpazilaUnit | null;
  /** The upazilas BRAC's list means; empty when it names none. */
  said: UpazilaUnit[];
  /** From the position to the upazila that the list means; 0 when they agree. */
  metres: number;
  /** The list says Sadar for what is now a police-station area of the city. */
  older: boolean;
}

export function place(c: Centre, districtEn: string, own: readonly UpazilaUnit[]): Placed {
  const said = c.upazila ? meant(c.upazila, { id: c.district_id, en: districtEn }, own) : [];
  if (c.position === 'unknown') {
    const only = said.length === 1 ? said[0]! : null;
    return { centre: c, at: only, said, metres: 0, older: false };
  }
  const p: Position = [c.lon, c.lat];
  const far = (u: UpazilaUnit) => distanceToPolygons(p, u.polys);
  const nearest = (list: readonly UpazilaUnit[]) =>
    list.map((u) => ({ u, m: far(u) })).sort((a, b) => a.m - b.m)[0]!;
  const here = own.find((u) => inBBox(p, u.bbox) && pointInPolygons(p, u.polys)) ?? nearest(own).u;
  if (!said.length || said.includes(here))
    return { centre: c, at: here, said, metres: 0, older: false };
  const named = nearest(said);
  const older = inCity(here.id) && /sadar/i.test(named.u.nameEn);
  const at = c.position === 'approximate' && !older && named.m > FAR ? named.u : here;
  return { centre: c, at, said, metres: named.m, older };
}

/** The Bangla name of an upazila that had none, or undefined. Never spelled out by ear. */
function nameFor(
  u: Areas['upazilas'][number],
  areas: Areas,
  placed: readonly Placed[],
): string | undefined {
  const district = areas.districts.find((d) => d.id === u.district_id)!;
  // The same upazila cut in two by a city border: both parts carry the same last two digits.
  const twin = areas.upazilas.find(
    (x) =>
      x.name.bn &&
      x.district_id === u.district_id &&
      x.name.en === u.name.en &&
      x.id.slice(6) === u.id.slice(6),
  );
  if (twin) return twin.name.bn!;
  if (u.name.en.replace(/\s*\(.*\)$/, '') === `${district.name.en} Sadar`)
    return `${district.name.bn} সদর`;
  // BRAC's own centres that name it: their area has a Bangla name in our table (atlas/area-names.mjs).
  const votes = new Map<string, number>();
  placed.forEach(({ centre: c, said }) => {
    if (c.area && said.some((x) => x.id === u.id) && !isOlder(c.district_id, c.upazila))
      votes.set(c.area, (votes.get(c.area) ?? 0) + 1);
  });
  return Array.from(votes).sort((a, b) => b[1] - a[1])[0]?.[0];
}

const table = (head: string[], rows: (string | number)[][]) =>
  [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n');

export function main(): void {
  const units = loadUpazilas(arg('source') ?? SOURCES.upazilas);
  const centres = readJson<Centre[]>(FILE.points);
  const areas = readJson<Areas>(FILE.areas);
  const byDistrict = new Map<string, UpazilaUnit[]>();
  units.forEach((u) => byDistrict.set(u.districtId, [...(byDistrict.get(u.districtId) ?? []), u]));
  const district = new Map(areas.districts.map((d) => [d.id, d.name]));
  const placed = centres.map((c) =>
    place(c, district.get(c.district_id)!.en, byDistrict.get(c.district_id)!),
  );

  const of: Record<string, string[]> = {};
  placed.forEach(({ centre, at }) => at && (of[at.id] ??= []).push(centre.id));
  // One line per upazila, so that a later change can be read.
  const rows = Object.keys(of)
    .sort()
    .map((id) => `"${id}":${JSON.stringify(of[id]!.sort((a, b) => Number(a) - Number(b)))}`);
  writeText(FILE.centres, `{\n${rows.join(',\n')}\n}`);

  const near = neighbours(
    units.map((u) => ({ districtId: u.id, polys: u.polys })),
    new Map(units.map((u) => [u.id, labelPoint(u.polys, 0.0005)])),
  );
  // An island touches nobody: the upazilas across the water, up to ISLAND metres away.
  units
    .filter((u) => !near.get(u.id)?.length)
    .forEach((u) => {
      const shore = u.polys.flatMap((poly) => poly[0] ?? []).filter((_, i) => i % 10 === 0);
      const across = units.filter(
        (x) => x !== u && shore.some((p) => distanceToPolygons(p, x.polys) < ISLAND),
      );
      near.set(
        u.id,
        across.map((x) => x.id),
      );
    });
  // Every pair once, under the smaller id; in the same district the last four digits are enough.
  const short = (id: string, x: string) => (x.slice(0, 4) === id.slice(0, 4) ? x.slice(4) : x);
  const pairs = new Map<string, Set<string>>();
  near.forEach((list, a) =>
    list.forEach((b) => {
      const [low, high] = a < b ? [a, b] : [b, a];
      pairs.set(low, (pairs.get(low) ?? new Set()).add(short(low, high)));
    }),
  );
  const nearText = JSON.stringify(
    Object.fromEntries(
      Array.from(pairs)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([id, list]) => [id, Array.from(list).sort().join(' ')]),
    ),
  );
  writeText(FILE.near, nearText);

  const found: Areas['upazilas'] = [];
  const mended: string[] = [];
  // Twice: the first round may name the twin of one that has no centre.
  for (let round = 0; round < 2; round++)
    areas.upazilas.forEach((u) => {
      if (u.name.bn) return;
      u.name.bn = nameFor(u, areas, placed) ?? null;
      if (u.name.bn) found.push(u);
    });
  areas.upazilas.forEach((u) => {
    const better = BETTER[u.id] ?? u.name.bn;
    if (better !== u.name.bn) mended.push(`${u.name.bn} ${better}`);
    u.name.bn = better;
  });
  if (found.length || mended.length) writeText(FILE.areas, JSON.stringify(areas, null, 2));
  const nameless = areas.upazilas.filter((u) => !u.name.bn);

  const sum = {
    centres: centres.length,
    exact: placed.filter((p) => p.centre.position === 'exact').length,
    differ: placed.filter((p) => p.metres > 0),
    unnamed: placed.filter((p) => p.centre.upazila && !p.said.length),
    nowhere: placed.filter((p) => !p.at),
  };
  const enOf = new Map(areas.upazilas.map((u) => [u.id, u.name.en]));
  const say = (u: UpazilaUnit) => enOf.get(u.id) + (inCity(u.id) ? ' (city)' : '');
  const older = sum.differ.filter((p) => p.older);
  /** The position is a guess and far off: the app follows BRAC's list. */
  const kept = sum.differ.filter((p) => p.said.includes(p.at!));
  const wrong = sum.differ
    .filter((p) => !p.older && !kept.includes(p))
    .sort((a, b) => b.metres - a.metres);
  const rowsOf = (list: Placed[]) =>
    list.map((p) => [
      p.centre.id,
      p.centre.name.replace(/\|/g, '/'),
      district.get(p.centre.district_id)!.en,
      p.centre.upazila,
      say(p.at!),
      p.centre.position,
      p.metres < 100 ? '< 0.1' : (p.metres / 1000).toFixed(1),
    ]);
  const cell = ['Id', 'Centre', 'District', 'BRAC writes', 'App shows', 'Position', 'km away'];
  const tally = (list: Placed[]) => {
    const n = new Map<string, number>();
    list.forEach((p) => {
      const k = `${district.get(p.centre.district_id)!.en}: ${p.centre.upazila}`;
      n.set(k, (n.get(k) ?? 0) + 1);
    });
    return Array.from(n)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([k, v]) => (v > 1 ? `${k} (${v})` : k))
      .join('; ');
  };
  writeText(
    FILE.report,
    `# Upazilas: what BRAC should check

Generated by \`data-pipeline/upazilas/build.ts\`. The app gives every centre the upazila its position
falls in. A guessed position more than ${FAR / 1000} km outside the upazila that BRAC names loses against the name.

- ${sum.centres} centres, ${sum.exact} with an exact position.
- ${sum.differ.length} stand outside the upazila that BRAC's list names: ${older.length} because the list says Sadar for what
  is now a police-station area of the city, ${wrong.length} for another reason (second table), and ${kept.length} with a
  guessed position so far off that the app follows the list (third table).
- ${sum.unnamed.length} name a place that is no upazila; the position decides there.
- ${sum.nowhere.length} have neither a position nor an upazila; the app lists them without one.
- ${nameless.length} of ${areas.upazilas.length} upazilas and city areas have no Bangla name yet; the app shows the English one.

## Upazilas without a Bangla name

The last column is our proposal. The app does not use it until BRAC has agreed.

${table(
  ['GeoCode', 'District', 'English name', 'Centres', 'Proposal'],
  nameless.map((u) => [
    u.id,
    district.get(u.district_id)!.en,
    u.name.en + (inCity(u.id) ? ' (city)' : ''),
    of[u.id]?.length ?? 0,
    SUGGESTED[u.id] ?? '',
  ]),
)}

## Spellings we changed

The Bangla names were collected from the addresses in BRAC's branch map. These had a slip in them, or
were spelled differently in our own table. The app shows them as below; please read them once.

${Object.entries(BETTER)
  .map(([id, bn]) => `${enOf.get(id)}: ${bn}`)
  .join('; ')}

## Centres outside the upazila that the list names

The distance is from the centre to the border of the named upazila. Several of these upazilas were
split off from the named one in recent years, so the list may only be older.

${table(cell, rowsOf(wrong))}

## Guessed positions far from the named upazila

Here the app shows what BRAC writes. The position needs a correction.

${table(cell, rowsOf(kept))}

## Sadar in the list, a police-station area of the city by position

${tally(older)}

## Places in the list that are no upazila

${tally(sum.unnamed)}

## Neither position nor upazila

${table(
  ['Id', 'Centre', 'District', 'BRAC writes'],
  sum.nowhere.map(({ centre: c }) => [
    c.id,
    c.name.replace(/\|/g, '/'),
    district.get(c.district_id)!.en,
    c.upazila || '-',
  ]),
)}
`,
  );
  console.log(`  centres ${sum.centres}, outside the named upazila ${sum.differ.length}
  (Sadar for a city area ${older.length}, other ${wrong.length}, guess far off ${kept.length}), no upazila named ${sum.unnamed.length}, placed nowhere ${sum.nowhere.length}
  Bangla names found ${found.length}, still missing ${nameless.length}
  ${path.basename(FILE.near)} ${kb(nearText.length)}, ${kb(gzipBytes(nearText))} gzipped
  ${path.basename(FILE.centres)} ${kb(gzipBytes(readText(FILE.centres)))} gzipped`);
  console.log(`  names: ${found.map((u) => `${u.name.en} ${u.name.bn}`).join('; ')}`);
  console.log(`  spelling mended: ${mended.join('; ') || 'none'}`);
  console.log(`  without: ${nameless.map((u) => `${u.id} ${u.name.en}`).join('; ')}`);
  console.log(
    `  no neighbours: ${
      units
        .filter((u) => !near.get(u.id)?.length)
        .map((u) => u.nameEn)
        .join(', ') || 'none'
    }`,
  );
}

if (isMain(import.meta.url)) main();

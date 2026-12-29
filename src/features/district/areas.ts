// The upazilas of a district and the areas of its city: what to call them, how to list them, and
// which ones touch. The first 495 of the 595 areas are upazilas, the rest are parts of a city.
import type { AdminAreasData, Schema } from '../../api/index.ts';

type Centre = Schema<'ServicePoint'>;

export interface Area {
  id: string;
  district_id: string;
  /** For links: the slug, or the id while there is none. */
  key: string;
  name: string;
  /** False while BRAC has no Bangla name for it: `name` is English then. */
  bangla: boolean;
  /** The city it is a part of; empty for an upazila. */
  city: string;
  /** Tells it from an area of the same name in the same district. */
  part: string;
}
export interface Areas {
  byId: ReadonlyMap<string, Area>;
  /** By district, in Bangla order, Sadar first. */
  of: ReadonlyMap<string, readonly Area[]>;
}

/** Digits five and six of the GeoCode say which city corporation; 00 is none, Dhaka has two. */
export const inCity = (id: string): boolean => id.slice(4, 6) !== '00';
const DHAKA: Readonly<Record<string, string>> = { '20': 'দক্ষিণ সিটি', '25': 'উত্তর সিটি' };

/** Sadar comes first, as everybody looks for it there. */
const sadar = (a: Area) => Number(a.name.endsWith('সদর'));
const byName = (a: Area, b: Area) => sadar(b) - sadar(a) || a.name.localeCompare(b.name, 'bn');

export function readAreas(data: Pick<AdminAreasData, 'districts' | 'upazilas'>): Areas {
  const districts = new Map(data.districts.map((d) => [d.id, d.name.bn]));
  const of = new Map<string, Area[]>();
  data.upazilas.forEach((u) => {
    const code = u.id.slice(4, 6);
    const own = DHAKA[code] ?? 'সিটি';
    const list = of.get(u.district_id) ?? [];
    list.push({
      id: u.id,
      district_id: u.district_id,
      key: u.slug ?? u.id,
      name: u.name.bn || u.name.en || u.id,
      bangla: !!u.name.bn,
      city: !inCity(u.id) ? '' : `${districts.get(u.district_id) ?? ''} ${own}`,
      part: !inCity(u.id) ? '' : own,
    });
    of.set(u.district_id, list);
  });
  of.forEach((list) => {
    list.forEach((a) => {
      if (!list.some((b) => b !== a && b.name === a.name)) a.part = '';
    });
    list.sort(byName);
  });
  return {
    of,
    byId: new Map(Array.from(of.values()).flatMap((list) => list.map((a) => [a.id, a]))),
  };
}

export interface Counted {
  area: Area;
  n: number;
}
export interface Listed {
  /** Upazilas, and city areas where a city has only one or two. */
  rows: Counted[];
  cities: { name: string; n: number; rows: Counted[] }[];
  /** Centres whose place nobody knows. */
  nowhere: number;
}
/** The areas of one district with their number of centres, the fullest first, a city's in a group. */
export function listAreas(list: readonly Area[], centres: readonly Centre[]): Listed {
  const counts = new Map<string, number>();
  centres.forEach((c) => {
    const id = c.upazila_id ?? '';
    counts.set(id, (counts.get(id) ?? 0) + 1);
  });
  const all = list
    .map((area) => ({ area, n: counts.get(area.id) ?? 0 }))
    .sort((a, b) => b.n - a.n || byName(a.area, b.area));
  const names = Array.from(new Set(list.map((a) => a.city).filter(Boolean)));
  const cities = names
    .map((name) => ({ name, rows: all.filter((x) => x.area.city === name) }))
    .filter((c) => c.rows.length > 2)
    .map((c) => ({ ...c, n: c.rows.reduce((sum, x) => sum + x.n, 0) }))
    .sort((a, b) => b.n - a.n);
  const grouped = new Set(cities.map((c) => c.name));
  return {
    rows: all.filter((x) => !grouped.has(x.area.city)),
    cities,
    nowhere: counts.get('') ?? 0,
  };
}

/** The areas that touch this one: those of its own district first. */
export function touching(
  file: Readonly<Record<string, string>>,
  id: string,
  byId: Areas['byId'],
): Area[] {
  const met: Area[] = [];
  const own = byId.get(id)?.district_id;
  Object.entries(file).forEach(([low, list]) => {
    list.split(' ').forEach((s) => {
      const high = s.length === 4 ? low.slice(0, 4) + s : s;
      const other = low === id ? high : high === id ? low : undefined;
      const area = other && byId.get(other);
      if (area) met.push(area);
    });
  });
  const far = (a: Area) => Number(a.district_id !== own);
  return met.sort(
    (a, b) => far(a) - far(b) || a.district_id.localeCompare(b.district_id) || byName(a, b),
  );
}

/** Letters to change, add or leave out to turn one word into the other. */
function steps(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        row[j]! + 1,
        next[j - 1]! + 1,
        row[j - 1]! + Number(a[i - 1] !== b[j - 1]),
      );
    row = next;
  }
  return row[b.length]!;
}
/**
 * The place in an upazila that BRAC's list names for a centre: মহাখালী, আগ্রাবাদ. Empty when it only
 * names an upazila or the district; the position says that better.
 */
export function placeIn(c: Centre, list: readonly Area[], district: string): string {
  const place = c.area?.normalize('NFC').trim() ?? '';
  const known = [district, ...list.map((a) => a.name)];
  const same = (name: string) =>
    name.startsWith(place) || steps(name.normalize('NFC'), place) <= (place.length < 7 ? 1 : 2);
  return !place || known.some(same) ? '' : place;
}

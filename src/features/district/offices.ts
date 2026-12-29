// The office list: filtered, grouped by upazila, a page at a time.
import type { Schema } from '../../api/index.ts';
import { normalizeInput } from '../../lib/format/index.ts';
import type { Area } from './areas.ts';

export type Office = Schema<'ServicePoint'>;
export interface OfficeGroup {
  /** The upazila or city area; undefined for offices whose place nobody knows. */
  area: Area | undefined;
  /** All offices of the group, also those not shown yet. */
  total: number;
  rows: Office[];
}
type ById = ReadonlyMap<string, Area>;

const plain = (s: string) =>
  normalizeInput(s)
    .toLowerCase()
    .replace(/[\s.,'’()-]/g, '');

/** `text` finds a name, a code, an upazila or the place that BRAC's list names. */
export function filterOffices(
  list: readonly Office[],
  type: string,
  text: string,
  areas?: ById,
): Office[] {
  const q = plain(text);
  return list.filter(
    (o) =>
      (type === 'all' || o.type === type) &&
      (!q ||
        plain(o.name).includes(q) ||
        plain(o.area ?? '').includes(q) ||
        plain(areas?.get(o.upazila_id ?? '')?.name ?? '').includes(q) ||
        (!!o.code && plain(o.code) === q)),
  );
}

/** Sadar first, then by name, no upazila last; `picked` moves its group and itself to the top. */
export function groupOffices(
  list: readonly Office[],
  areas: ById,
  limit: number,
  picked?: string,
): OfficeGroup[] {
  const by = new Map<string, Office[]>();
  list.forEach((o) => {
    const id = o.upazila_id ?? '';
    const g = by.get(id);
    if (g) g.push(o);
    else by.set(id, [o]);
  });
  const has = (rows: Office[]) => Number(!!picked && rows.some((o) => o.id === picked));
  const first = (area: Area | undefined) => (!area ? -1 : area.name.endsWith('সদর') ? 1 : 0);
  const groups = Array.from(by, ([id, rows]) => ({
    area: areas.get(id),
    rows: rows
      .slice()
      .sort(
        (a, b) => Number(b.id === picked) - Number(a.id === picked) || a.name.localeCompare(b.name),
      ),
  })).sort(
    (a, b) =>
      has(b.rows) - has(a.rows) ||
      first(b.area) - first(a.area) ||
      (a.area?.name ?? '').localeCompare(b.area?.name ?? '', 'bn'),
  );
  let left = limit;
  return groups.flatMap(({ area, rows }) => {
    const shown = rows.slice(0, Math.max(0, left));
    left -= shown.length;
    return shown.length ? [{ area, total: rows.length, rows: shown }] : [];
  });
}

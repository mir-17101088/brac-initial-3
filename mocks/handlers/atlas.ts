// Districts, service points and district guides (api/paths/atlas.yaml), answered from
// mocks/fixtures/atlas/. The reference for the real back end; how search works is in search/.
import { OTHER_NAMES } from '../../src/api/district-names.ts';
import type { Schema } from '../../src/api/types.ts';
import { districtParam, json, MockProblem, queryOne, route } from '../core/kit.ts';
import { must } from '../db/atlas-files.ts';
import { centreIndex, type Found } from './search/centres.ts';

type Atlas = Schema<'Atlas'>;
type Point = Schema<'ServicePoint'>;

/** Every centre with its upazila; the second file goes the other way round, upazila to centres. */
async function join(): Promise<Point[]> {
  const [rows, centres] = await Promise.all([
    must<Omit<Point, 'upazila_id'>[]>('service-points.json'),
    must<Record<string, string[]>>('centre-upazilas.json'),
  ]);
  const of = new Map(
    Object.entries(centres).flatMap(([upazila, ids]) => ids.map((id) => [id, upazila] as const)),
  );
  return rows.map((p) => ({ ...p, upazila_id: of.get(p.id) ?? null }));
}
let joined: Promise<Point[]> | undefined;
const points = () => (joined ??= join());

/** Worked out at the first search, then kept: the list only changes with an import. In slices,
 * because in the demo this runs in the page, on the phone. */
async function prepare(): Promise<(text: string) => Found<Point>> {
  const [rows, atlas] = await Promise.all([points(), must<Atlas>('atlas.json')]);
  const index = centreIndex<Point>(
    new Map(
      atlas.districts.map((d) => [d.id, [d.name_en, d.name, ...(OTHER_NAMES[d.slug] ?? [])]]),
    ),
    new Map(atlas.point_types.map((t) => [t.id, t.name])),
  );
  for (let i = 0; i < rows.length; i += 200) {
    index.add(rows.slice(i, i + 200));
    await new Promise((next) => setTimeout(next));
  }
  return index.find;
}
let prepared: ReturnType<typeof prepare> | undefined;
const search = () => (prepared ??= prepare());

export const handlers = [
  route('get', '/atlas', {}, async (ctx) => json(ctx, await must<Atlas>('atlas.json'))),
  route('get', '/service-points/map', {}, async (ctx) => {
    const rows = (await points())
      .filter((p) => p.position !== 'unknown')
      .map((p) => [p.id, p.district_id, p.type, p.x, p.y, p.position === 'approximate' ? 1 : 0]);
    return json(ctx, { fields: ['id', 'district_id', 'type', 'x', 'y', 'approximate'], rows });
  }),
  route('get', '/service-points/search', { query: ['q'] }, async (ctx) => {
    const q = (queryOne(ctx, 'q') ?? '').trim();
    const none: Found<Point> = { items: [], total: 0, near: false };
    return json(ctx, q.length < 2 ? none : (await search())(q));
  }),
  route('get', '/service-points/:id', {}, async (ctx) => {
    const p = (await points()).find((x) => x.id === ctx.params.id);
    if (!p) throw new MockProblem(404, 'not_found');
    return json(ctx, p);
  }),
  route('get', '/districts/:district_id/service-points', {}, async (ctx) => {
    const id = districtParam(ctx.params.district_id);
    return json(ctx, { items: (await points()).filter((p) => p.district_id === id) });
  }),
  route('get', '/districts/:district_id/guide', {}, async (ctx) =>
    json(ctx, await must(`guides/${districtParam(ctx.params.district_id)}.json`)),
  ),
];

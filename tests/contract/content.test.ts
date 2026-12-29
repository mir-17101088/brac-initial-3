// @vitest-environment node
// BRAC's content as `python scripts/intake.py` and `python scripts/centres.py` leave it: every file
// keeps the contract, and the files agree with each other. Run it after every delivery.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { authorizationFor, useMockApi } from '../../mocks/node.ts';
import type { Schema } from '../../src/api/types.ts';
import { bundleSpec, makeValidator, ROOT } from './spec.ts';

const FOLDER = 'mocks/fixtures/atlas';
const read = <T>(file: string): T => JSON.parse(readFileSync(join(ROOT, file), 'utf8')) as T;
const atlas = read<Schema<'Atlas'>>(`${FOLDER}/atlas.json`);
const centres = read<Schema<'ServicePoint'>[]>(`${FOLDER}/service-points.json`);
const guides = readdirSync(join(ROOT, FOLDER, 'guides')).map((f) =>
  read<Schema<'DistrictGuide'>>(`${FOLDER}/guides/${f}`),
);
const validate = makeValidator(bundleSpec());
useMockApi();

/** What the page gets: the sample server puts some answers together from several files. */
async function problems(schema: string, path: string) {
  const res = await fetch(`https://app.test/api/v1${path}`, {
    headers: { Authorization: authorizationFor('staff') },
  });
  return validate({ $ref: `#/components/schemas/${schema}` }, await res.json());
}

test('the atlas, the centres and every guide keep the contract', async () => {
  expect(await problems('Atlas', '/atlas')).toBeNull();
  for (const { id, has_guide } of atlas.districts) {
    expect(await problems('ServicePointList', `/districts/${id}/service-points`), id).toBeNull();
    if (has_guide) expect(await problems('DistrictGuide', `/districts/${id}/guide`), id).toBeNull();
  }
});

test('a district says it has a guide exactly when it has one', () => {
  const said = atlas.districts.filter((d) => d.has_guide).map((d) => d.id);
  expect(said.sort()).toEqual(guides.map((g) => g.district_id).sort());
});

test('every photo lies in public/photos in both sizes, the big ones with their blurred copies', () => {
  const all = [
    ...atlas.landscapes.map((l) => l.photo),
    ...guides.flatMap((g) => [...g.institutions, ...g.places, ...g.foods].map((x) => x.photo)),
    ...Object.values(read<Record<string, Schema<'Photo'>>>('content/page-photos.json')),
  ];
  const files = all.flatMap((p) => (p ? [`${p.src}.webp`, `${p.src}-600.webp`] : []));
  for (const { picture: p } of atlas.districts)
    if (p) files.push(...['', '-600', '-mist', '-soft'].map((end) => `${p.src}${end}.webp`));
  expect(files.filter((f) => !existsSync(join(ROOT, 'public', f)))).toEqual([]);
});

test('the numbers on the map are the numbers in the list', () => {
  const count = (test: (c: Schema<'ServicePoint'>) => boolean) => centres.filter(test).length;
  expect(new Set(centres.map((c) => c.id)).size).toBe(centres.length);
  expect(atlas.service_point_total).toBe(centres.length);
  for (const t of atlas.point_types) expect(t.count, t.id).toBe(count((c) => c.type === t.id));
  for (const d of atlas.districts) {
    const mine = centres.filter((c) => c.district_id === d.id);
    expect(d.point_total, d.slug).toBe(mine.length);
    for (const t of atlas.point_types)
      expect(d.points_by_type[t.id] ?? 0, `${d.slug} ${t.id}`).toBe(
        mine.filter((c) => c.type === t.id).length,
      );
  }
});

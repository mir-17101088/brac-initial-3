// Step 3: what the sample server answers, from the steps before.
//   mocks/fixtures/admin-areas.json   names, slugs and order, from out/admin-master.json
//   mocks/fixtures/atlas/atlas.json   only how a district is drawn (outline, label, mark, neighbours),
//                                     from out/geo/; everything else in that file stays as it is
//
//   node data-pipeline/fixtures/build.ts   then the upazilas step, which adds Bangla names
import path from 'node:path';
import type { Schema } from '../../src/api/types.ts';
import type { AdminMaster } from '../admin-master/build.ts';
import { isMain } from '../lib/cli.ts';
import { readJson, writeJson } from '../lib/io.ts';
import { OUT, SAMPLE } from '../lib/paths.ts';

/** When BRAC's lists came, and its text about Rajbari. Not the clock, so that a rebuild changes nothing. */
const LISTS = '2026-09-23T19:38:00+06:00';
const RAJBARI = '2026-09-26T16:25:00+06:00';

export function buildAreas(master: AdminMaster): Schema<'AdminAreas'> {
  return {
    updated_at: RAJBARI,
    divisions: master.divisions.map(({ id, name, order }) => ({ id, name: full(name), order })),
    districts: master.districts.map((d) => ({
      id: d.id,
      slug: d.slug,
      name: full(d.name),
      division_id: d.division_id,
      order: d.order,
      upazila_count: d.upazila_count,
      updated_at: d.slug === 'rajbari' ? RAJBARI : LISTS,
    })),
    upazilas: master.upazilas.map(({ id, district_id, slug, name, order }) => ({
      id,
      district_id,
      slug,
      name,
      order,
    })),
  };
}

/** Every division and district has its Bangla name; an upazila may lack it. */
function full(name: { bn: string | null; en: string }): { bn: string; en: string } {
  if (!name.bn) throw new Error(`${name.en}: no Bangla name`);
  return { bn: name.bn, en: name.en };
}

/** The drawn parts of every district in atlas.json, from out/geo/. */
export function drawn(): (
  id: string,
) => Pick<Schema<'AtlasDistrict'>, 'outline' | 'label' | 'mark' | 'neighbours'> {
  const geo = <T>(name: string) => readJson<T>(path.join(OUT.geoDir, name));
  const { districts } = geo<{ districts: { id: string; d: string; label: [number, number] }[] }>(
    'national.json',
  );
  const marks = geo<Record<string, string>>('marks.json');
  const neighbours = geo<Record<string, string[]>>('neighbours.json');
  return (id) => {
    const d = districts.find((x) => x.id === id);
    if (!d || !marks[id]) throw new Error(`district ${id} is not in out/geo`);
    return { outline: d.d, label: d.label, mark: marks[id], neighbours: neighbours[id] ?? [] };
  };
}

export function main(): void {
  const areas = buildAreas(readJson<AdminMaster>(OUT.adminMaster));
  writeJson(SAMPLE.areas, areas, true);
  const atlas = readJson<Schema<'Atlas'>>(SAMPLE.atlas);
  const of = drawn();
  for (const d of atlas.districts) Object.assign(d, of(d.id));
  writeJson(SAMPLE.atlas, atlas);
  console.log(`fixtures: ${areas.upazilas.length} upazilas, ${atlas.districts.length} outlines`);
}

if (isMain(import.meta.url)) main();

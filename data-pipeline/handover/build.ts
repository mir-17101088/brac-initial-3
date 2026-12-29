// The data the back end starts with, as JSON in handover/seed/ (its README names every file):
//
//   corepack pnpm seed
//
// Run it again after every change of centres, guides, clues or facts; a test fails while the files
// are older than the app's own data.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Schema } from '../../src/api/types.ts';
import { isMain } from '../lib/cli.ts';
import { readJson } from '../lib/io.ts';
import { FIXTURES_DIR, ROOT } from '../lib/paths.ts';

export const SEED_DIR = path.join(ROOT, 'handover', 'seed');
const NOTICE =
  'KEEP ON THE SERVER. While a round is open its answer never leaves the server: no district, ' +
  'no clue id, not this file.';

const atlasFile = <T>(name: string) => readJson<T>(path.join(FIXTURES_DIR, 'atlas', name));

export interface SeedFile {
  /** The contract's schema for one row (components.schemas); null where the contract has none. */
  schema: string | null;
  rows: readonly unknown[];
  /** Keys around the rows; without them the file is a plain list. */
  head?: Record<string, unknown>;
}

export function buildSeed(): Record<string, SeedFile> {
  const atlas = atlasFile<Schema<'Atlas'>>('atlas.json');
  const areas = readJson<Schema<'AdminAreas'>>(path.join(FIXTURES_DIR, 'admin-areas.json'));
  const upazilaOf = new Map(
    Object.entries(atlasFile<Record<string, string[]>>('centre-upazilas.json')).flatMap(
      ([upazila, ids]) => ids.map((id) => [id, upazila] as const),
    ),
  );
  const { districts: clues, ...bank } = atlasFile<{ districts: unknown[] }>('clue-bank.json');
  const guides = readdirSync(path.join(FIXTURES_DIR, 'atlas', 'guides')).sort();
  return {
    'divisions.json': { schema: 'Division', rows: areas.divisions },
    'districts.json': { schema: 'AtlasDistrict', rows: atlas.districts },
    'district-index.json': { schema: 'DistrictIndexEntry', rows: areas.districts },
    'upazilas.json': { schema: 'Upazila', rows: areas.upazilas },
    'centre-types.json': {
      schema: 'Atlas/properties/point_types/items',
      rows: atlas.point_types,
    },
    'centres.json': {
      schema: 'ServicePoint',
      rows: atlasFile<{ id: string }[]>('service-points.json').map((c) => ({
        ...c,
        upazila_id: upazilaOf.get(c.id) ?? null,
      })),
    },
    'landscapes.json': { schema: 'Landscape', rows: atlas.landscapes },
    'guides.json': { schema: 'DistrictGuide', rows: guides.map((f) => atlasFile(`guides/${f}`)) },
    'clue-bank.json': { schema: null, rows: clues, head: { notice: NOTICE, ...bank } },
    'facts-brac.json': {
      schema: null,
      rows: readJson<unknown[]>(path.join(ROOT, 'content', 'brac-facts.json')),
    },
    'facts-districts.json': {
      schema: null,
      rows: readJson<unknown[]>(path.join(ROOT, 'content', 'district-facts.json')),
    },
  };
}

/** One row a line, so that a change can be read. */
export function seedText({ rows, head }: SeedFile): string {
  const list = `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]`;
  if (!head) return `${list}\n`;
  const keys = Object.entries(head).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)},`);
  return `{\n${keys.join('\n')}\n"districts": ${list}\n}\n`;
}

if (isMain(import.meta.url)) {
  mkdirSync(SEED_DIR, { recursive: true });
  for (const [name, file] of Object.entries(buildSeed())) {
    writeFileSync(path.join(SEED_DIR, name), seedText(file));
    console.log(`${name}: ${file.rows.length}`);
  }
}

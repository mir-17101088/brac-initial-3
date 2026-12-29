// @vitest-environment node
// handover/seed: what the back end imports keeps the contract, hangs together, holds nothing private
// and is as new as the app's own data.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSeed, SEED_DIR, seedText } from '../../data-pipeline/handover/build.ts';
import type { Schema } from '../../src/api/types.ts';
import { bundleSpec, makeValidator } from './spec.ts';

const seed = buildSeed();
const files = Object.entries(seed);
const rows = <T>(name: string) => seed[name]!.rows as T[];
const ids = (name: string) => new Set(rows<{ id: string }>(name).map((r) => r.id));
const latin = (s: string) => s.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));

describe('handover/seed', () => {
  const validate = makeValidator(bundleSpec());

  it.each(files.filter(([, f]) => f.schema))('%s: every row keeps the contract', (_name, file) => {
    const wrong = file.rows
      .map((r) => validate({ $ref: `#/components/schemas/${file.schema}` }, r))
      .filter(Boolean);
    expect(wrong.slice(0, 3)).toEqual([]);
    expect(file.rows.length).toBeGreaterThan(0);
  });

  it('every district, upazila and type that a row names exists', () => {
    const [divisions, districts, upazilas, types] = [
      ids('divisions.json'),
      ids('districts.json'),
      ids('upazilas.json'),
      ids('centre-types.json'),
    ];
    expect(districts.size).toBe(64);
    expect(ids('district-index.json')).toEqual(districts);
    const centres = rows<Schema<'ServicePoint'>>('centres.json');
    expect(ids('centres.json').size).toBe(centres.length);
    for (const c of centres) {
      expect(districts.has(c.district_id) && types.has(c.type), c.id).toBe(true);
      expect(c.upazila_id === null || upazilas.has(c.upazila_id), c.id).toBe(true);
    }
    for (const u of rows<Schema<'Upazila'>>('upazilas.json'))
      expect(districts.has(u.district_id), u.id).toBe(true);
    for (const d of rows<Schema<'AtlasDistrict'>>('districts.json'))
      expect(divisions.has(d.division_id), d.id).toBe(true);
    for (const g of rows<Schema<'DistrictGuide'>>('guides.json'))
      expect(districts.has(g.district_id)).toBe(true);
  });

  it('the clue bank covers every district, its sets point at real clues, and it says "keep on the server"', () => {
    const bank = rows<{ district_id: string; clues: { text: string }[]; sets: number[][] }>(
      'clue-bank.json',
    );
    expect(new Set(bank.map((d) => d.district_id))).toEqual(ids('districts.json'));
    for (const d of bank)
      for (const set of d.sets) {
        expect(set, d.district_id).toHaveLength(4);
        expect(
          set.every((i) => d.clues[i]?.text),
          d.district_id,
        ).toBe(true);
      }
    expect(seed['clue-bank.json']!.head?.notice).toMatch(/never leaves the server/);
  });

  it('every fact names its source', () => {
    for (const f of [
      ...rows<{ source_url: string }>('facts-brac.json'),
      ...rows<{ source_url: string }>('facts-districts.json'),
    ])
      expect(f.source_url).toMatch(/^https?:\/\//);
  });

  it.each(files)('%s: no private numbers or e-mails, and as new as the app', (name, file) => {
    const text = seedText(file);
    expect(latin(text).match(/(?<!\d)(?:\+?88)?[ -]?01[3-9](?:[ -]?\d){8}(?!\d)/g)).toBeNull();
    expect(text.match(/[\w.+-]+@[\w-]+\.\w+/g)).toBeNull();
    const old = readFileSync(join(SEED_DIR, name), 'utf8').replace(/\r\n/g, '\n') !== text;
    expect(old, `${name} is out of date: run "corepack pnpm seed"`).toBe(false);
  });
});

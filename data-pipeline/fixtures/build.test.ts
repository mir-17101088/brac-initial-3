// @vitest-environment node
// The sample server's files are what the pipeline makes: nobody has edited them by hand.
import { expect, it } from 'vitest';
import type { Schema } from '../../src/api/types.ts';
import type { AdminMaster } from '../admin-master/build.ts';
import { readJson } from '../lib/io.ts';
import { OUT, SAMPLE } from '../lib/paths.ts';
import { validateAll } from '../validate/build.ts';
import { buildAreas, drawn } from './build.ts';

it('admin-areas.json comes from the admin master; only missing Bangla names were added', () => {
  const now = readJson<Schema<'AdminAreas'>>(SAMPLE.areas);
  const fresh = buildAreas(readJson<AdminMaster>(OUT.adminMaster));
  const added = new Map(now.upazilas.map((u) => [u.id, u.name.bn]));
  for (const u of fresh.upazilas) u.name = { bn: u.name.bn ?? added.get(u.id)!, en: u.name.en };
  // The upazilas step also corrects a few spellings (data-pipeline/upazilas/names.ts).
  const same = fresh.upazilas.filter((u) => u.name.bn === added.get(u.id)).length;
  expect(same).toBeGreaterThan(560);
  const plain = (a: Schema<'AdminAreas'>) => ({
    ...a,
    upazilas: a.upazilas.map((u) => ({ ...u, name: u.name.en })),
  });
  expect(plain(now)).toEqual(plain(fresh));
});

it('atlas.json draws the districts as out/geo has them', () => {
  const of = drawn();
  for (const d of readJson<Schema<'Atlas'>>(SAMPLE.atlas).districts)
    expect(d).toMatchObject(of(d.id));
});

it('every file keeps the contract', () => {
  expect(validateAll().errors).toEqual([]);
});

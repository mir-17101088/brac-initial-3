// @vitest-environment node
// GET /service-points/search on the sample server: the table that the back end runs too, then a
// sweep over the list itself. The rule: mocks/handlers/search/.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import atlas from '../../mocks/fixtures/atlas/atlas.json';
import areas from '../../mocks/fixtures/admin-areas.json';
import { centreIndex } from '../../mocks/handlers/search/centres.ts';
import { sounds } from '../../mocks/handlers/search/sound.ts';
import { wordsOf } from '../../mocks/handlers/search/words.ts';
import { authorizationFor, useMockApi } from '../../mocks/node.ts';
import { OTHER_NAMES } from '../../src/api/district-names.ts';
import type { Schema } from '../../src/api/types.ts';
import { idOf, searchCases, wrongWith, type SearchAnswer } from '../contract/search-cases.ts';
import { bundleSpec, makeValidator } from '../contract/spec.ts';

/** Read, not imported: the list is too long for the type checker. */
const centres = JSON.parse(
  readFileSync('mocks/fixtures/atlas/service-points.json', 'utf8'),
) as Schema<'ServicePoint'>[];

useMockApi();
const ask = async (q: string) => {
  const url = `https://app.test/api/v1/service-points/search?q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: { Authorization: authorizationFor('staff') } });
  expect(res.status).toBe(200);
  return (await res.json()) as SearchAnswer;
};

describe('api/search-cases.json', () => {
  it('names centres that are in the list', () => {
    const known = new Set(centres.map((p) => `${p.id} ${p.name}`));
    const named = searchCases.flatMap((c) => [
      ...(c.first ?? []),
      ...(c.among ?? []),
      ...(c.not ?? []),
    ]);
    expect(named.filter((x) => !known.has(x))).toEqual([]);
    expect(named.every((x) => idOf(x))).toBe(true);
    expect(searchCases.length).toBeGreaterThanOrEqual(40);
  });

  it.each(searchCases.map((c) => [c.q, c.why, c] as const))('%s (%s)', async (q, _why, c) => {
    expect(wrongWith(c, await ask(q))).toEqual([]);
  });

  it('keeps the contract, also for less than two characters', async () => {
    const validate = makeValidator(bundleSpec());
    for (const q of ['savar', 'rajbari xyz', 'x', '--', 'কখগঘঙ'])
      expect(
        validate({ $ref: '#/components/schemas/ServicePointSearch' }, await ask(q)),
      ).toBeNull();
    expect(await ask('x')).toEqual({ items: [], total: 0, near: false });
  });
});

describe('the whole list', () => {
  const district = new Map(atlas.districts.map((d) => [d.id, d]));
  const { add, find } = centreIndex<Schema<'ServicePoint'>>(
    new Map(
      atlas.districts.map((d) => [d.id, [d.name_en, d.name, ...(OTHER_NAMES[d.slug] ?? [])]]),
    ),
    new Map(atlas.point_types.map((t) => [t.id, t.name])),
  );
  add(centres);
  /** Always the same "random" numbers (mulberry32). */
  const numbers = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const same = (p: Schema<'ServicePoint'>) => `${p.name.toLowerCase()}|${p.district_id}`;
  const count = new Map<string, number>();
  for (const p of centres) count.set(same(p), (count.get(same(p)) ?? 0) + 1);
  const next = numbers(20261230);
  const sample = centres
    .filter((p) => count.get(same(p)) === 1)
    .map((p) => ({ p, n: next() }))
    .sort((a, b) => a.n - b.n)
    .slice(0, 300)
    .map((x) => x.p);

  /** The same name as somebody else would write it. */
  const other = (name: string) =>
    name
      .toLowerCase()
      .replace(/o/g, 'a')
      .replace(/z/g, 'j')
      .replace(/sh/g, 's')
      .replace(/ee/g, 'i')
      .replace(/ph/g, 'f');
  const starts = (name: string) =>
    wordsOf(name)
      .map((w) => w.slice(0, 4))
      .join(' ');
  type Way = (name: string, d: { name: string; name_en: string }) => string;
  const ways: [string, Way][] = [
    ['name district', (n, d) => `${n} ${d.name_en}`],
    ['district name', (n, d) => `${d.name_en} ${n}`],
    ['name জেলা', (n, d) => `${n} ${d.name}`],
    ['জেলা name', (n, d) => `${d.name} ${n}`],
    ['name in another spelling, জেলা', (n, d) => `${other(n)} ${d.name}`],
    ['first letters of each word, জেলা', (n, d) => `${starts(n)} ${d.name}`],
  ];
  it.each(ways)('%s: finds 300 centres among the 20', (way, text) => {
    const missed = sample.filter((p) => {
      const q = text(p.name, district.get(p.district_id)!).slice(0, 80);
      return !find(q).items.some((x) => x.id === p.id);
    });
    console.info(`search, ${way}: ${sample.length - missed.length} of ${sample.length}`);
    expect(missed.length / sample.length, missed.map((p) => p.name).join(', ')).toBeLessThan(0.01);
  });

  it('Bangla and English names of the same place sound alike', () => {
    const joined = (s: string) => wordsOf(s.replace(/\(.*?\)/g, ' ')).join('');
    const pairs = areas.upazilas.flatMap((u) => (u.name.bn ? [[u.name.bn, u.name.en]] : []));
    const met = pairs.filter(([bn, en]) => {
      const [english] = sounds(joined(en!));
      return sounds(joined(bn!)).some((s) => s.short === english?.short);
    });
    console.info(`search, upazilas: ${met.length} of ${pairs.length} sound alike in both scripts`);
    // The rest have two names: Chattogram Port is বন্দর.
    expect(met.length / pairs.length).toBeGreaterThan(0.93);
  });
});

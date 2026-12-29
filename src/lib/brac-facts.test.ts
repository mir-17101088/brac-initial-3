import { describe, expect, it } from 'vitest';
import raw from '../../content/brac-facts.json';
import { asOf, districtsWith, fact, factsOf, findFact, kindFact, kindsFor } from './brac-facts.ts';

// Node's fs, which the app's tsconfig leaves untyped on purpose (as in home-photo.test.ts).
type Fs = { readFileSync(path: string, encoding: 'utf8'): string };
const { process } = globalThis as unknown as {
  process: { getBuiltinModule(id: string): unknown };
};
const atlas = JSON.parse(
  (process.getBuiltinModule('node:fs') as Fs).readFileSync(
    'mocks/fixtures/atlas/atlas.json',
    'utf8',
  ),
) as {
  service_point_total: number;
  point_types: { id: string; count: number }[];
  districts: { points_by_type: Record<string, number> }[];
};

describe('facts about BRAC', () => {
  it('has a sentence, a title and a source for every fact, each under its own id', () => {
    expect(new Set(raw.map((f) => f.id)).size).toBe(raw.length);
    for (const f of raw) {
      expect(f.bn.trim(), f.id).not.toBe('');
      expect(f.title_bn.trim(), f.id).not.toBe('');
      expect(f.source_title.trim(), f.id).not.toBe('');
      expect(f.source_url, f.id).toMatch(/^https:\/\//);
    }
  });

  it('writes figures and years in Bangla digits', () => {
    expect(fact('founded').year).toBe('১৯৭২');
    for (const f of raw) expect(`${f.bn}${f.value_bn ?? ''}`, f.id).not.toMatch(/[0-9]/);
  });

  it('gives a year with every figure of reach that home shows', () => {
    for (const id of ['reach-2025', 'one-in-seven', 'women-2025', 'safe-delivery'])
      expect(fact(id).year, id).toBe('২০২৫');
  });

  it('puts a time beside every figure: its year, or when it was read', () => {
    expect(asOf(fact('health'))).toBe('২০২৫ সালের হিসাব');
    expect(asOf(fact('students-total'))).toBe('ব্র্যাকের পাতায় দেখা, ডিসেম্বর ২০২৬');
    // The sentence has the year already, or there is no figure.
    expect(asOf(fact('one-in-seven'))).toBeNull();
    expect(asOf(fact('first-place'))).toBeNull();
    for (const topic of ['field', 'enterprise', 'reach'] as const)
      for (const f of factsOf(topic))
        if (f.value) expect(asOf(f) ?? `${f.text} ${f.value}`, f.id).toMatch(/[০-৯]{4}/);
  });

  it('knows a topic from a wrong address', () => {
    expect(findFact('health')?.topic).toBe('field');
    expect(findFact('nothing')).toBeUndefined();
    expect(findFact(undefined)).toBeUndefined();
    expect(() => fact('nothing')).toThrow();
  });

  it('has fields of work and enterprises to show', () => {
    expect(factsOf('field').length).toBeGreaterThan(10);
    expect(factsOf('enterprise').length).toBeGreaterThan(5);
  });
});

describe('kinds of centre', () => {
  it('links only to kinds the atlas has and to facts that exist', () => {
    const kinds = atlas.point_types.map((t) => t.id);
    for (const kind of kinds) {
      const f = kindFact(kind);
      if (f) expect(kindsFor(f.id)).toContain(kind);
    }
    for (const id of ['microfinance', 'health', 'education', 'legal', 'migration', 'aarong'])
      for (const kind of kindsFor(id)) expect(kinds, id).toContain(kind);
  });

  it('counts the same centres in the list of kinds, in the districts and in the total', () => {
    let total = 0;
    for (const t of atlas.point_types) {
      const inDistricts = atlas.districts.reduce((n, d) => n + (d.points_by_type[t.id] ?? 0), 0);
      expect(inDistricts, t.id).toBe(t.count);
      total += t.count;
    }
    expect(total).toBe(atlas.service_point_total);
  });

  it('counts the districts that have a kind', () => {
    expect(districtsWith('a', [{ points_by_type: { a: 2 } }, { points_by_type: { b: 1 } }])).toBe(
      1,
    );
    expect(districtsWith('mf', atlas.districts)).toBe(64);
  });
});

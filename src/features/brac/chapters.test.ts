import { describe, expect, it } from 'vitest';
import { kindsFor } from '../../lib/brac-facts.ts';
import { ALL, ENTERPRISES, FIELDS, moreOn, neighbours, PLACES, YEARS } from './chapters.ts';

// Node's fs, which the app's tsconfig leaves untyped on purpose (as in lib/home-photo.test.ts).
type Fs = { readFileSync(path: string, encoding: 'utf8'): string };
const { process } = globalThis as unknown as {
  process: { getBuiltinModule(id: string): unknown };
};
const atlas = JSON.parse(
  (process.getBuiltinModule('node:fs') as Fs).readFileSync(
    'mocks/fixtures/atlas/atlas.json',
    'utf8',
  ),
) as { point_types: { id: string }[]; districts: { slug: string; name: string }[] };
const nameOf = (slug: string) => atlas.districts.find((d) => d.slug === slug)?.name;
const kinds = atlas.point_types.map((t) => t.id);

describe('the story of BRAC by years', () => {
  it('goes forward in time and ends today, with every centre', () => {
    const years = YEARS.slice(0, -1).map((s) => s.year!);
    expect([...years].sort()).toEqual(years);
    expect(YEARS[YEARS.length - 1]).toEqual({ year: null, facts: [], kind: ALL });
  });

  it('tells only what is sure, and under its own year', () => {
    for (const s of YEARS)
      for (const f of s.facts) {
        expect(f.sure, f.id).toBe(true);
        if (f.year) expect(f.year, f.id).toBe(s.year);
      }
  });

  it('marks a district only where the sentence names it', () => {
    for (const s of YEARS.filter((x) => x.place)) {
      // The second step of 1972 goes on in the same place.
      const text = YEARS.filter((x) => x.year === s.year)
        .flatMap((x) => x.facts)
        .map((f) => f.text);
      expect(text.join(' '), s.place).toContain(nameOf(s.place!));
    }
  });

  it('lights only kinds of centre that the atlas has', () => {
    for (const s of YEARS) if (s.kind && s.kind !== ALL) expect(kinds).toContain(s.kind);
  });
});

describe('topics', () => {
  it('have a sentence, and what else is said about them is sure', () => {
    for (const f of [...FIELDS, ...ENTERPRISES]) {
      expect(f.text, f.id).not.toBe('');
      for (const m of moreOn(f.id)) expect(m.sure, m.id).toBe(true);
      for (const k of kindsFor(f.id)) expect(kinds, f.id).toContain(k);
    }
    expect(moreOn('founder').every((f) => f.topic === 'person' && f.sure)).toBe(true);
  });

  it('stand in a district only where their sentences name it', () => {
    for (const [id, slug] of Object.entries(PLACES)) {
      const own = [...FIELDS, ...YEARS.flatMap((s) => s.facts)].find((f) => f.id === id);
      const text = [own?.text, ...moreOn(id).map((f) => f.text)].join(' ');
      expect(text, id).toContain(nameOf(slug));
    }
  });

  it('lead from one to the next and back again', () => {
    const [first, second] = FIELDS;
    expect(neighbours(first!)?.after).toBe(second);
    expect(neighbours(second!)?.before).toBe(first);
    expect(neighbours(first!)?.before).toBe(FIELDS[FIELDS.length - 1]);
    expect(neighbours(YEARS[0]!.facts[0]!)).toBeUndefined();
  });
});

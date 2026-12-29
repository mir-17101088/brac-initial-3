import { describe, expect, test } from 'vitest';
import {
  fold,
  matchDistricts,
  nearestDistricts,
  OTHER_NAMES,
  type Named,
} from './district-names.ts';

// The real 64 names. Read with Node's fs, which the app's tsconfig leaves untyped on purpose (as in
// styles/tokens.test.ts); src/api may not import from mocks.
type Fs = { readFileSync(path: string, encoding: 'utf8'): string };
const { process } = globalThis as unknown as {
  process: { getBuiltinModule(id: string): unknown };
};
const fs = process.getBuiltinModule('node:fs') as Fs;
const { districts } = JSON.parse(fs.readFileSync('mocks/fixtures/atlas/atlas.json', 'utf8')) as {
  districts: Named[];
};
const first = (text: string) => matchDistricts(districts, text)[0]?.slug;

describe('matchDistricts', () => {
  test('every district is first for its own name, in Bangla and in English', () => {
    expect(districts).toHaveLength(64);
    for (const d of districts) {
      expect(first(d.name)).toBe(d.slug);
      expect(first(d.name_en)).toBe(d.slug);
      expect(first(`${d.name} জেলা`)).toBe(d.slug);
    }
  });

  test('no two districts become the same name, and no other name belongs to two', () => {
    const owner = new Map<string, string>();
    for (const d of districts)
      for (const n of new Set([d.name, d.name_en, ...(OTHER_NAMES[d.slug] ?? [])].map(fold))) {
        expect(`${n} ${owner.get(n) ?? d.slug}`).toBe(`${n} ${d.slug}`);
        owner.set(n, d.slug);
      }
  });

  test('other names point at real districts and come first', () => {
    const slugs = new Set(districts.map((d) => d.slug));
    for (const [slug, names] of Object.entries(OTHER_NAMES)) {
      expect(slugs.has(slug)).toBe(true);
      for (const n of names) expect(`${n} ${first(n)}`).toBe(`${n} ${slug}`);
    }
  });

  test.each([
    ['রাজবাড়ি', 'rajbari'],
    ['রাজবাড়ি', 'rajbari'], // ড় as one character
    ['রাজবারী', 'rajbari'],
    ['রাজ বাড়ী', 'rajbari'],
    ['বরিসাল', 'barishal'],
    ['চাপাইনবাবগঞ্জ', 'chapainababganj'],
    ['চাঁপাই নবাবগঞ্জ', 'chapainababganj'],
    ['চাঁপাই-নবাবগন্জ', 'chapainababganj'],
    ['নওগা', 'naogaon'],
    ['নেত্রকোণা', 'netrakona'],
    ['মুন্সীগঞ্জ', 'munshiganj'],
    ['মুনশিগঞ্জ', 'munshiganj'],
    ['রাঙ্গামাটি', 'rangamati'],
    ['রাঙামাটি', 'rangamati'],
    ['টাংগাইল', 'tangail'],
    ['লক্ষীপুর', 'lakshmipur'],
    ['বগুরা', 'bogura'],
    ['ব্রাহ্মনবাড়ীয়া', 'brahmanbaria'],
    ['Kishorganj', 'kishoreganj'],
    ['Barisal', 'barishal'],
    ['Chittagong', 'chattogram'],
    ['Comilla', 'cumilla'],
    ['Jessore', 'jashore'],
    ['Bogra', 'bogura'],
    ['Khagrachari', 'khagrachhari'],
    ['Maulvibazar', 'moulvibazar'],
    ['Netrokona', 'netrakona'],
    ['Jhalakathi', 'jhalokati'],
    ['Chapai Nawabganj', 'chapainababganj'],
    ["cox's bazaar", 'coxs-bazar'],
    ['RAJBARI DISTRICT', 'rajbari'],
  ])('%s', (text, slug) => expect(first(text)).toBe(slug));

  test('the name as typed comes before names that only sound like it', () => {
    expect(matchDistricts(districts, 'শ')[0]?.name.startsWith('শ')).toBe(true);
    expect(matchDistricts(districts, 'ব')[0]?.name.startsWith('ব')).toBe(true);
  });

  test('nothing for nothing', () => {
    for (const t of ['', '  ', '-', 'ঁ', 'xyzxyz'])
      expect(matchDistricts(districts, t)).toEqual([]);
  });
});

describe('nearestDistricts', () => {
  test.each([
    ['ফরিদপর', 'faridpur'],
    ['কুড়িগম', 'kurigram'],
    ['Tangial', 'tangail'],
    ['Dinajpir', 'dinajpur'],
  ])('%s', (text, slug) => {
    expect(matchDistricts(districts, text)).toEqual([]);
    expect(nearestDistricts(districts, text)[0]?.slug).toBe(slug);
  });
  test('stays silent when no name is close', () => {
    for (const t of ['ab', 'Rajbari Sadar', 'microfinance', 'হাসপাতাল'])
      expect(nearestDistricts(districts, t)).toEqual([]);
  });
});

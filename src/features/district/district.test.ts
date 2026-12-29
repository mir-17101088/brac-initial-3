import { describe, expect, test } from 'vitest';
import type { AtlasDistrict } from '../../api/index.ts';
import { placeFor } from './facts.ts';
import { farText, middle, nearest } from './near.ts';
import { filterOffices, groupOffices, type Office } from './offices.ts';
import { listAreas, placeIn, readAreas, touching } from './areas.ts';

const d = (id: string, more: Partial<AtlasDistrict> = {}) =>
  ({
    id,
    division_id: '30',
    name: id,
    neighbours: ['x', 'y'],
    label: [0, 0],
    point_total: 10,
    upazila_count: 5,
    ...more,
  }) as unknown as AtlasDistrict;
const o = (id: string, name: string, upazila: string | null, more: Partial<Office> = {}) =>
  ({
    id,
    name,
    upazila_id: upazila,
    area: null,
    type: 'mf',
    code: null,
    position: 'exact',
    x: 0,
    y: 0,
    ...more,
  }) as Office;
const upazila = (id: string, slug: string, bn: string | null) => ({
  id,
  district_id: id.slice(2, 4),
  slug,
  name: { bn, en: slug },
  order: 1,
});
const areas = readAreas({
  districts: [
    { id: '82', name: { bn: 'রাজবাড়ী', en: 'Rajbari' } },
    { id: '26', name: { bn: 'ঢাকা', en: 'Dhaka' } },
  ] as Parameters<typeof readAreas>[0]['districts'],
  upazilas: [
    upazila('30820073', 'pangsha', 'পাংশা'),
    upazila('30820076', 'rajbari-sadar', 'রাজবাড়ী সদর'),
    upazila('30820047', 'kalukhali', null),
    upazila('30260072', 'savar', 'সাভার'),
    upazila('30262016', 'dhanmondi-2016', 'ধানমন্ডি'),
    upazila('30262516', 'dhanmondi-2516', 'ধানমন্ডি'),
    upazila('30262526', 'gulshan', 'গুলশান'),
    upazila('30262507', 'banani', 'বনানী'),
  ],
});

describe('placeFor', () => {
  test('city districts leave the upazila count out', () => {
    expect(placeFor(d('a', { upazila_count: null }), 'ঢাকা')).toBe('ঢাকা বিভাগ');
  });
});

describe('offices', () => {
  const list = [
    o('1', 'Pangsha', '30820073', { code: '463' }),
    o('2', 'Alipur', '30820076'),
    o('3', 'Belgachi', '30820076', { type: 'bank' }),
    o('4', 'Somewhere', null),
  ];
  const ids = (type: string, text: string) =>
    filterOffices(list, type, text, areas.byId).map((x) => x.id);

  test('name, code in either digits, upazila and type', () => {
    expect(ids('all', 'pang')).toEqual(['1']);
    expect(ids('all', '৪৬৩')).toEqual(['1']);
    expect(ids('all', 'পাংশা')).toEqual(['1']);
    expect(ids('bank', '')).toEqual(['3']);
  });

  test('Sadar first, no upazila last, cut at the limit, the picked office on top', () => {
    const groups = (limit: number, picked?: string) =>
      groupOffices(list, areas.byId, limit, picked);
    expect(groups(2).map((g) => [g.area?.name, g.total, g.rows.length])).toEqual([
      ['রাজবাড়ী সদর', 2, 2],
    ]);
    expect(groups(20).map((g) => g.area?.name)).toEqual(['রাজবাড়ী সদর', 'পাংশা', undefined]);
    expect(groups(20, '1')[0]!.rows[0]!.id).toBe('1');
  });
});

describe('upazilas', () => {
  test('the same name twice gets its city, a missing Bangla name stays English', () => {
    expect(areas.byId.get('30262016')).toMatchObject({
      city: 'ঢাকা দক্ষিণ সিটি',
      part: 'দক্ষিণ সিটি',
    });
    expect(areas.byId.get('30262526')).toMatchObject({ city: 'ঢাকা উত্তর সিটি', part: '' });
    expect(areas.byId.get('30820047')).toMatchObject({
      name: 'kalukhali',
      bangla: false,
      city: '',
    });
  });
  test('the fullest first; three or more areas of a city stand together', () => {
    const { rows, cities, nowhere } = listAreas(areas.of.get('26')!, [
      o('1', 'A', '30262507'),
      o('2', 'B', '30260072'),
      o('3', 'C', null),
    ]);
    expect(rows.map((x) => x.area.name)).toEqual(['সাভার', 'ধানমন্ডি']);
    expect(cities.map((c) => [c.name, c.n, c.rows[0]!.area.name])).toEqual([
      ['ঢাকা উত্তর সিটি', 1, 'বনানী'],
    ]);
    expect(nowhere).toBe(1);
  });
  test('neighbours in both directions, the own district first', () => {
    const file = { '30260072': '30820073', '30820047': '0073 0076' };
    expect(touching(file, '30820073', areas.byId).map((a) => a.key)).toEqual([
      'kalukhali',
      'savar',
    ]);
  });
  test('a place inside an upazila is told, the upazila itself is not', () => {
    const dhaka = areas.of.get('26')!;
    const at = (area: string) => placeIn(o('1', 'A', '30262507', { area }), dhaka, 'ঢাকা');
    expect(at('মহাখালী')).toBe('মহাখালী');
    expect([at('বনানি'), at('ঢাকা'), at('')]).toEqual(['', '', '']);
  });
});

describe('nearest', () => {
  test('in a straight line, without itself and without guesses', () => {
    const points = [
      { id: 'a', x: 0, y: 0 },
      { id: 'b', x: 9, y: 0 },
      { id: 'c', x: 2, y: 0, approx: true },
      { id: 'd', x: 4, y: 0 },
    ];
    expect(nearest(points, { x: 0, y: 0 }, 5, 'a').map((p) => p.point.id)).toEqual(['d', 'b']);
  });
  test('the middle one of several', () => {
    const at = (id: string, x: number) => o(id, id, null, { x });
    expect(middle([at('a', 0), at('b', 5), at('c', 11)])?.id).toBe('b');
    expect(middle([o('a', 'a', null, { position: 'approximate' })])).toBeUndefined();
  });
  test('in words', () => {
    expect([0.04, 0.31, 2.34, 41.2].map(farText)).toEqual([
      'একই জায়গায়',
      '~৩০০ মিটার',
      '~২.৩ কিমি',
      '~৪১ কিমি',
    ]);
  });
});

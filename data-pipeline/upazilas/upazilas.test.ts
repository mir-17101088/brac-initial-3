import { describe, expect, it } from 'vitest';
import areas from '../../mocks/fixtures/admin-areas.json';
import centres from '../../mocks/fixtures/atlas/centre-upazilas.json';
import pointsFile from '../../mocks/fixtures/atlas/service-points.json';
import near from '../../public/geo/upazilas.json';
import type { UpazilaUnit } from '../lib/upazilas.ts';
import { inCity, place } from './build.ts';
import { meant } from './names.ts';

const points = pointsFile as { id: string; district_id: string; position: string }[];
const square = (id: string, nameEn: string, lon: number): UpazilaUnit => ({
  id,
  divisionId: id.slice(0, 2),
  districtId: id.slice(2, 4),
  divisionEn: '',
  districtEn: 'Gazipur',
  nameEn,
  areaKm2: 1,
  polys: [
    [
      [
        [lon, 24],
        [lon + 0.1, 24],
        [lon + 0.1, 24.1],
        [lon, 24.1],
        [lon, 24],
      ],
    ],
  ],
  bbox: { minX: lon, minY: 24, maxX: lon + 0.1, maxY: 24.1 },
});
const own = [
  square('30330030', 'Gazipur Sadar', 90),
  square('30330036', 'Kapasia', 90.1),
  square('30333315', 'Basan', 90.2),
];
const centre = (upazila: string, lon: number, position: 'exact' | 'approximate' | 'unknown') => ({
  id: '1',
  name: 'x',
  district_id: '33',
  upazila,
  area: null,
  lat: 24.05,
  lon,
  position,
});

describe('the upazila that the list means', () => {
  const names = (said: string, id: string, en: string, list: string[]) =>
    meant(
      said,
      { id, en },
      list.map((nameEn, i) => ({ id: String(i), nameEn })),
    ).map((u) => u.nameEn);
  it('knows other spellings', () => {
    expect(names('Ullah Para', '88', 'Sirajganj', ['Ullapara', 'Kazipur'])).toEqual(['Ullapara']);
    expect(names('Comilla Sadar Dakshin', '19', 'Cumilla', ['Sadar Dakkhin', 'Laksam'])).toEqual([
      'Sadar Dakkhin',
    ]);
  });
  it('does not take Sadarpur for Sadar, or a city area for an upazila', () => {
    expect(names('Sadarpur', '29', 'Faridpur', ['Faridpur Sadar', 'Sadarpur'])).toEqual([
      'Sadarpur',
    ]);
    expect(names('Mohakhali', '26', 'Dhaka', ['Banani', 'Gulshan'])).toEqual([]);
    expect(names('Dhaka', '26', 'Dhaka', ['Dhamrai'])).toEqual([]);
  });
});

describe('where a centre is', () => {
  const at = (...a: Parameters<typeof centre>) => place(centre(...a), 'Gazipur', own);
  it('goes by the position, not by the name', () => {
    expect(at('Kapasia', 90.05, 'exact')).toMatchObject({ at: { nameEn: 'Gazipur Sadar' } });
    expect(at('Gazipur Sadar', 90.25, 'exact')).toMatchObject({
      at: { nameEn: 'Basan' },
      older: true,
    });
  });
  it('trusts the name over a guess that is far away', () => {
    expect(at('Gazipur Sadar', 90.15, 'approximate').at!.nameEn).toBe('Gazipur Sadar');
    expect(at('Mouchak', 90.15, 'approximate').at!.nameEn).toBe('Kapasia');
  });
  it('without a position only a clear name counts', () => {
    expect(at('Kapasia', 0, 'unknown').at!.nameEn).toBe('Kapasia');
    expect(at('', 0, 'unknown').at).toBeNull();
  });
});

describe('the files the app reads', () => {
  const district = new Map(areas.upazilas.map((u) => [u.id, u.district_id]));
  it('give every placed centre one upazila of its own district', () => {
    const of = new Map(
      Object.entries(centres).flatMap(([u, ids]) => ids.map((id): [string, string] => [id, u])),
    );
    const wrong = points.filter((p) =>
      of.has(p.id) ? district.get(of.get(p.id)!) !== p.district_id : p.position !== 'unknown',
    );
    expect(wrong.map((p) => p.id)).toEqual([]);
  });
  it('name neighbours that exist, every pair once', () => {
    const met = new Set<string>();
    for (const [id, list] of Object.entries(near))
      for (const s of list.split(' ')) {
        const other = s.length === 4 ? id.slice(0, 4) + s : s;
        expect(district.has(id) && district.has(other) && id < other).toBe(true);
        met.add(id).add(other);
      }
    expect(met.size).toBe(595);
  });
  it('tell 495 upazilas from the city areas', () => {
    expect(areas.upazilas.filter((u) => !inCity(u.id))).toHaveLength(495);
  });
});

// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { gzipBytes } from '../lib/io.ts';
import { OUT, SAMPLE } from '../lib/paths.ts';
import type { MultiPolygonCoords, Position } from '../lib/geo.ts';
import { GEO_BUDGET_GZ, markPath, neighbours, NATIONAL_TARGET_GZ } from './build.ts';

const MARK_PATTERN = /^[MmLlHhVvCcSsQqTtAaZz0-9 ,.eE+-]+$/;

describe('markPath', () => {
  it('fits an outline into the 64×64 mark box with the contract path grammar', () => {
    const square: MultiPolygonCoords = [
      [
        [
          [89, 23],
          [90, 23],
          [90, 24],
          [89, 24],
          [89, 23],
        ],
      ],
    ];
    const d = markPath(square);
    expect(d).toMatch(MARK_PATTERN);
    const nums = d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
    // First point is absolute and inside the padded box.
    expect(nums[0]).toBeGreaterThanOrEqual(4);
    expect(nums[0]).toBeLessThanOrEqual(60);
  });
});

describe('neighbours', () => {
  it('pairs districts that share border vertices, clockwise from north', () => {
    // A centre square with one square to the north and one to the east.
    const sq = (x: number, y: number): MultiPolygonCoords => [
      [
        [
          [x, y],
          [x + 1, y],
          [x + 1, y + 1],
          [x, y + 1],
          [x, y],
        ],
      ],
    ];
    const units = [
      { districtId: 'C', polys: sq(90, 23) },
      { districtId: 'N', polys: sq(90, 24) },
      { districtId: 'E', polys: sq(91, 23) },
    ];
    const labels = new Map<string, Position>([
      ['C', [90.5, 23.5]],
      ['N', [90.5, 24.5]],
      ['E', [91.5, 23.5]],
    ]);
    const nb = neighbours(units, labels);
    expect(nb.get('C')).toEqual(['N', 'E']);
    expect(nb.get('N')).toEqual(['C']);
  });
});

describe('the map files', () => {
  const geoDir = OUT.geoDir;

  it('keeps every file within the budget', () => {
    const size = (...p: string[]) => gzipBytes(readFileSync(path.join(...p), 'utf8'));
    expect(size(geoDir, 'national.json')).toBeLessThanOrEqual(NATIONAL_TARGET_GZ);
    const maps = readdirSync(SAMPLE.districtMaps);
    expect(maps).toHaveLength(64);
    for (const f of maps)
      expect(size(SAMPLE.districtMaps, f), f).toBeLessThanOrEqual(GEO_BUDGET_GZ);
  });

  it('gives Rajbari its six neighbours, clockwise from north', () => {
    const nb = JSON.parse(readFileSync(path.join(geoDir, 'neighbours.json'), 'utf8')) as Record<
      string,
      string[]
    >;
    expect(nb['82']).toEqual(['56', '29', '55', '44', '50', '76']);
    expect(Object.keys(nb)).toHaveLength(64);
  });

  it('writes 64 marks in the contract path grammar', () => {
    const marks = JSON.parse(readFileSync(path.join(geoDir, 'marks.json'), 'utf8')) as Record<
      string,
      string
    >;
    expect(Object.keys(marks)).toHaveLength(64);
    for (const d of Object.values(marks)) {
      expect(d).toMatch(MARK_PATTERN);
      expect(d.length).toBeLessThanOrEqual(20000);
    }
  });
});

// The published water files: the great rivers and lakes are where they should be, islands included.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { decodeLine } from '../../src/lib/travel/index.ts';
import { inside, type Ring } from '../../src/ui/atlas/geometry.ts';
import { project, type Projection } from './geom.ts';

const read = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
const { projection } = read<{ projection: Projection }>('data-pipeline/out/geo/national.json');
type File = { q: number; great: string[][]; water?: string[][]; near?: string[][] };

describe.each(['water', 'base'] as const)('%s.json', (name) => {
  const f = read<File>(`public/geo/${name}.json`);
  const wet = (shapes: string[][], lat: number, lon: number) => {
    const [x, y] = project(projection, lon, lat);
    return shapes.some((shape) => {
      const hits = shape.filter((g) => {
        const l = decodeLine(g, f.q);
        const r: Ring = [];
        for (let i = 0; i < l.length; i += 2) r.push([l[i]!, l[i + 1]!]);
        return inside(r, x, y);
      });
      return hits.length % 2 === 1;
    });
  };
  test.each([
    ['the Padma north of Rajbari', 23.801, 89.62],
    ['the Meghna at Chandpur', 23.22, 90.62],
    ['the Jamuna under its bridge', 24.398, 89.778],
  ])('%s is a great river', (_, lat, lon) => expect(wet(f.great, lat, lon)).toBe(true));
  test.each([
    ['Rajbari town', 23.757, 89.645],
    ['Bhola town', 22.686, 90.648],
    ['Dhaka', 23.78, 90.4],
  ])('%s is land', (_, lat, lon) =>
    expect(wet([...f.great, ...(f.water ?? f.near)!], lat, lon)).toBe(false),
  );
  test('Kaptai Lake is there, and not as a river', () => {
    const at = [22.62, 22.66, 22.7, 22.74, 22.8, 22.86].flatMap((lat) =>
      [92.18, 92.2, 92.22, 92.24, 92.26, 92.28].map((lon) => [lat, lon] as const),
    );
    expect(at.some(([lat, lon]) => wet((f.water ?? f.near)!, lat, lon))).toBe(true);
    expect(at.some(([lat, lon]) => wet(f.great, lat, lon))).toBe(false);
  });
});

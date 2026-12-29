import { describe, expect, it } from 'vitest';
import { bn } from './format/index.ts';
import { HOME_PHOTO, lightOf } from './home-photo.ts';
import lights from './photo-light.json';

// Node's fs, which the app's tsconfig leaves untyped on purpose (as in api/district-names.test.ts).
type Fs = {
  readFileSync(path: string, encoding: 'utf8'): string;
  existsSync(path: string): boolean;
};
const { process } = globalThis as unknown as {
  process: { getBuiltinModule(id: string): unknown };
};
const fs = process.getBuiltinModule('node:fs') as Fs;
const { districts, service_point_total } = JSON.parse(
  fs.readFileSync('mocks/fixtures/atlas/atlas.json', 'utf8'),
) as {
  districts: { slug: string; picture: { src: string } | null }[];
  service_point_total: number;
};
const heroes = [HOME_PHOTO, ...districts.flatMap((d) => (d.picture ? [d.picture.src] : []))];

describe('hero photos', () => {
  it.each(heroes)('%s has been through scripts/mist.py', (src) => {
    for (const kind of ['', '-600', '-mist', '-soft'])
      expect(fs.existsSync(`public${src}${kind}.webp`), `${src}${kind}.webp`).toBe(true);
    expect(Object.keys(lights)).toContain(src);
  });

  it('gives two colours as "r, g, b"', () => {
    for (const pair of Object.values(lights)) {
      expect(pair).toHaveLength(2);
      for (const c of pair) expect(c).toMatch(/^\d{1,3}, \d{1,3}, \d{1,3}$/);
    }
  });

  it('falls back to the light of the home photo', () => {
    expect(lightOf(undefined)).toEqual(lightOf(HOME_PHOTO));
    expect(lightOf('/photos/not-prepared')).toEqual(lightOf(HOME_PHOTO));
    expect(lightOf('/photos/hero_93')).not.toEqual(lightOf(HOME_PHOTO));
  });
});

describe('the first screen in index.html', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  it('shows the number the data has', () => {
    expect(html).toContain(`<b>${bn(service_point_total)}</b>`);
  });
  it('starts with the home photo', () => {
    expect(html).toContain(`${HOME_PHOTO}-600.webp`);
    expect(html).toContain(`${HOME_PHOTO}-mist.webp`);
  });
});

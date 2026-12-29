// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import facts from '../../content/district-facts.json';
import { buildPlaces } from './build.ts';

test('the 64 files are up to date, and their facts stand word for word in content/', () => {
  const places = buildPlaces();
  expect(places.size).toBe(64);
  places.forEach((place, id) => {
    const file = new URL(`../../public/places/${id}.json`, import.meta.url);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(place);
    place.facts.forEach((f) => {
      const own = facts.find((x) => x.district_id === id && x.bn === f.text);
      expect(own).toMatchObject({ confidence: 'high', source_url: f.url });
    });
  });
});

import { matchPath } from 'react-router';
import { describe, expect, test } from 'vitest';
import { href, PATHS } from './index.ts';

describe('href builders match their route patterns', () => {
  const cases: [keyof typeof PATHS, string][] = [
    ['home', href.home()],
    ['map', href.map()],
    ['map', href.map('d', 'rajbari')],
    ['today', href.today()],
    ['week', href.week()],
    ['route', href.route()],
    ['route', href.route('dhaka', 'o-120', 'rail')],
    ['district', href.district('rajbari', 'people')],
    ['offices', href.offices('rajbari')],
    ['office', href.office('120')],
    ['contribute', href.contribute('rajbari')],
  ];
  test.each(cases)('%s: %s', (key, url) => {
    expect(matchPath(PATHS[key], url)).not.toBeNull();
  });

  test('a route with only its start leaves the rest out', () => {
    expect(href.route('dhaka')).toBe('/route/dhaka');
  });
});

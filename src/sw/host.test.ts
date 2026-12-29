// The host of the demo (vercel.json) must hand out the worker as a file and never let it, or a page,
// grow old. Another server needs the same: docs/ARCHITECTURE.md, "Without a line".
import { expect, it } from 'vitest';
import config from '../../vercel.json' with { type: 'json' };

const fits = (source: string, path: string) => new RegExp(`^${source}$`).test(path);
const cacheOf = (path: string) =>
  config.headers
    .filter((h) => fits(h.source, path))
    .flatMap((h) => h.headers)
    .filter((h) => h.key === 'Cache-Control')
    .map((h) => h.value);
const isPage = (path: string) => config.rewrites.some((r) => fits(r.source, path));

it('sends the worker as itself and every page as index.html, both asked for anew each time', () => {
  expect(isPage('/sw.js')).toBe(false);
  for (const path of ['/', '/d/rajbari', '/o/4012', '/route/rajbari/dhaka', '/me'])
    expect(isPage(path), path).toBe(true);
  for (const path of ['/sw.js', '/', '/index.html', '/d/rajbari'])
    expect(cacheOf(path), path).toEqual(['no-cache']);
});

it('keeps files with a hash in their name for good, and says so when one is gone', () => {
  for (const path of ['/assets/index-AAAAAAAA.js', '/assets/sample/64-AAAAAAAA.js']) {
    expect(cacheOf(path)).toEqual(['public, max-age=31536000, immutable']);
    expect(isPage(path)).toBe(false);
  }
  for (const path of ['/geo/travel.json', '/places/01.json', '/photos/hero_82.webp'])
    expect([isPage(path), cacheOf(path)]).toEqual([false, []]);
});

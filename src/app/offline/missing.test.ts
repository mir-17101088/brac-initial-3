import { beforeEach, expect, it, vi } from 'vitest';
import { careful, isMissing } from './missing.ts';

const gone = (file: string) =>
  new TypeError(`Failed to fetch dynamically imported module: https://app.example/assets/${file}`);
const line = (online: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
/** What came of opening the page: itself, the error in its place, or the app is loading again. */
const open = (load: () => Promise<string>, reload: () => void) =>
  Promise.race([
    careful(load, String, reload)(),
    new Promise((r) => setTimeout(() => r('loading again'), 20)),
  ]);

beforeEach(() => sessionStorage.clear());

it('knows a missing file from a mistake in the page', () => {
  expect(isMissing(gone('a.js'))).toBe(true);
  expect(isMissing(new Error('Unable to preload CSS for /assets/a.css'))).toBe(true);
  expect(isMissing(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(false);
});

it('loads the app again when the file is gone, once', async () => {
  line(true);
  const reload = vi.fn();
  const page = () => Promise.reject<string>(gone('MapPage-1.js'));
  expect(await open(page, reload)).toBe('loading again');
  expect(reload).toHaveBeenCalledTimes(1);
  // The server still hands out the old index.html: now the error page, not a loop.
  expect(await open(page, reload)).toMatch(/MapPage-1/);
  expect(await open(page, reload)).toMatch(/MapPage-1/);
  expect(reload).toHaveBeenCalledTimes(1);
});

it('does not try without a line, or for any other mistake', async () => {
  const reload = vi.fn();
  line(false);
  expect(await open(() => Promise.reject(gone('MapPage-1.js')), reload)).toMatch(/MapPage-1/);
  line(true);
  expect(await open(() => Promise.reject(new Error('oh')), reload)).toBe('Error: oh');
  expect(await open(() => Promise.resolve('page'), reload)).toBe('page');
  expect(reload).not.toHaveBeenCalled();
});

import { beforeEach, expect, test } from 'vitest';
import { readRecent, remember } from './recent.ts';

beforeEach(() => localStorage.clear());

test('keeps the last four, newest first, each once', () => {
  for (const n of ['a', 'b', 'c', 'd', 'a', 'e']) remember({ to: `/d/${n}`, name: n });
  expect(readRecent().map((r) => r.name)).toEqual(['e', 'a', 'd', 'c']);
});

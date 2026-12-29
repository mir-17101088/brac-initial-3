import { describe, expect, it } from 'vitest';
import { isDue, mayReload } from './rules.ts';

const NOON = Date.UTC(2026, 11, 30, 6);
const MINUTE = 60_000;

describe('looking for a new version', () => {
  it('happens at the first start, then at most once an hour', () => {
    expect(isDue(null, NOON)).toBe(true);
    expect(isDue(NOON, NOON)).toBe(false);
    expect(isDue(NOON, NOON + 59 * MINUTE)).toBe(false);
    expect(isDue(NOON, NOON + 60 * MINUTE)).toBe(true);
  });

  it('is not stopped by a clock that was wrong', () => {
    expect(isDue(NOON + 400 * 24 * 60 * MINUTE, NOON)).toBe(true);
  });
});

describe('loading the page again by itself', () => {
  const box = () => {
    const kept = new Map<string, string>();
    return {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    };
  };

  it('happens once for the same trouble, and again for another', () => {
    const store = box();
    expect(mayReload('build 1, map', store)).toBe(true);
    expect(mayReload('build 1, map', store)).toBe(false);
    expect(mayReload('build 2, map', store)).toBe(true);
    // Two troubles that take turns don't make a loop.
    expect(mayReload('build 1, map', store)).toBe(false);
    expect(mayReload('build 2, map', store)).toBe(false);
  });

  it('never happens where it could not be remembered', () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
    };
    expect(mayReload('x', null)).toBe(false);
    expect(mayReload('x', full)).toBe(false);
    expect(mayReload('x', { getItem: () => null, setItem: () => undefined })).toBe(false);
  });

  it('survives something unreadable in its place', () => {
    const store = box();
    store.setItem('bd.reloaded', '{"a":');
    expect(mayReload('x', store)).toBe(true);
    expect(mayReload('x', store)).toBe(false);
  });
});

import { beforeEach, expect, test } from 'vitest';
import { openBag, phoneStore, type BagState, type BagStore } from './bag.ts';
import { seeded } from './random.ts';

const items = Array.from({ length: 64 }, (_, i) => `i${i}`);
const inMemory = (): BagStore => {
  const m = new Map<string, BagState>();
  return { read: (n) => m.get(n), write: (n, s) => void m.set(n, s) };
};
beforeEach(() => localStorage.clear());

test('nothing repeats until everything has come up, and the last ones wait after a refill', () => {
  for (const seed of ['a', 'b', 'c', 'd', 'e']) {
    const bag = openBag('t', items, { rng: seeded(seed), store: inMemory(), rest: 8 });
    const row = Array.from({ length: 64 * 5 }, () => bag.draw());
    for (let c = 0; c < 5; c++) expect(new Set(row.slice(c * 64, c * 64 + 64)).size).toBe(64);
    const last = new Map<string, number>();
    row.forEach((item, at) => {
      if (last.has(item)) expect(at - last.get(item)!).toBeGreaterThan(8);
      last.set(item, at);
    });
  }
});

test('small bags work too', () => {
  for (const n of [1, 2, 3, 5]) {
    const bag = openBag('s', items.slice(0, n), { rng: seeded('s'), store: inMemory() });
    const row = Array.from({ length: n * 4 }, () => bag.draw());
    for (let c = 0; c < 4; c++) expect(new Set(row.slice(c * n, c * n + n)).size).toBe(n);
    if (n > 1) row.forEach((x, i) => i && expect(x).not.toBe(row[i - 1]));
  }
});

test('a wish chooses among what is left, never among what is used', () => {
  const bag = openBag('w', items, { rng: seeded('w'), store: inMemory() });
  const low = (i: string) => (Number(i.slice(1)) < 10 ? 0 : 1);
  const row = Array.from({ length: 64 }, () => bag.draw(low));
  expect(row.slice(0, 10).every((i) => low(i) === 0)).toBe(true);
  expect(new Set(row).size).toBe(64);
});

test('the bag goes on after a new visit', () => {
  const first = openBag('v', items, { rng: seeded('1'), store: phoneStore() });
  const before = Array.from({ length: 40 }, () => first.draw());
  const later = openBag('v', items, { rng: seeded('2'), store: phoneStore() });
  expect(later.left()).toBe(24);
  const after = Array.from({ length: 24 }, () => later.draw());
  expect(new Set([...before, ...after]).size).toBe(64);
  expect(JSON.stringify(localStorage).length).toBeLessThan(600);
});

test('a full, blocked or broken store never stops a game', () => {
  const blocked = phoneStore(() => {
    throw new Error('blocked');
  });
  const full = phoneStore(
    () =>
      ({
        getItem: () => '{broken',
        setItem: () => {
          throw new Error('full');
        },
      }) as unknown as Storage,
  );
  for (const store of [blocked, full]) {
    const bag = openBag('b', items, { rng: seeded('b'), store });
    expect(new Set(Array.from({ length: 64 }, () => bag.draw())).size).toBe(64);
  }
});

test('items that are gone are forgotten, new ones come in', () => {
  const store = inMemory();
  const a = openBag('n', ['a', 'b', 'c', 'd'], { rng: seeded('n'), store });
  a.draw();
  a.draw();
  const b = openBag('n', ['c', 'd', 'e', 'f'], { rng: seeded('n'), store });
  const row = Array.from({ length: b.left() }, () => b.draw());
  expect(row).toContain('e');
  expect(new Set(row).size).toBe(row.length);
});

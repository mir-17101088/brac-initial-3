import { expect, test } from 'vitest';
import { freshSeed, seeded } from './random.ts';

test('the same seed gives the same row, another seed another one', () => {
  const row = (seed: string) => {
    const r = seeded(seed);
    return Array.from({ length: 20 }, () => r.int(1000));
  };
  expect(row('a')).toEqual(row('a'));
  expect(row('a')).not.toEqual(row('b'));
  expect(new Set(Array.from({ length: 50 }, freshSeed)).size).toBe(50);
});

test('whole numbers stay in range and come up equally often', () => {
  const r = seeded('fair');
  const n = 7;
  const seen = new Array<number>(n).fill(0);
  const draws = 70_000;
  for (let i = 0; i < draws; i++) seen[r.int(n)]!++;
  // Chi-squared with 6 degrees of freedom: above 22.5 happens once in a thousand rows.
  const each = draws / n;
  expect(seen.reduce((s, k) => s + (k - each) ** 2 / each, 0)).toBeLessThan(22.5);
  const f = Array.from({ length: 1000 }, () => r.float());
  expect(Math.min(...f)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...f)).toBeLessThan(1);
});

test('the shuffle puts every item in every place equally often, and all orders come up', () => {
  const r = seeded('shuffle');
  const items = [0, 1, 2, 3, 4];
  const rounds = 60_000;
  const place = items.map(() => items.map(() => 0));
  const orders = new Map<string, number>();
  for (let i = 0; i < rounds; i++) {
    const out = r.shuffle(items);
    out.forEach((item, at) => place[item]![at]!++);
    orders.set(out.join(''), (orders.get(out.join('')) ?? 0) + 1);
  }
  const each = rounds / items.length;
  place.flat().forEach((k) => expect(Math.abs(k - each) / each).toBeLessThan(0.04));
  // All 120 orders, chi-squared with 119 degrees of freedom: above 172 is one in a thousand.
  expect(orders.size).toBe(120);
  const mean = rounds / 120;
  expect([...orders.values()].reduce((s, k) => s + (k - mean) ** 2 / mean, 0)).toBeLessThan(172);
  expect(items).toEqual([0, 1, 2, 3, 4]);
});

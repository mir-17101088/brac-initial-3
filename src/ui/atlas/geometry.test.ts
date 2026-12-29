import { describe, expect, test } from 'vitest';
import { ringIn, type Ring } from './geometry.ts';

describe('ringIn', () => {
  const square: Ring = [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ];
  const size = (r: Ring) =>
    Math.abs(
      r.reduce(
        (s, p, i) => s + p[0] * r[(i + 1) % r.length]![1] - r[(i + 1) % r.length]![0] * p[1],
        0,
      ) / 2,
    );
  test('keeps a ring that lies inside', () =>
    expect(ringIn(square, [-1, -1, 11, 11])).toEqual(square));
  test('cuts it at the box', () => expect(size(ringIn(square, [4, 4, 20, 20]))).toBe(36));
  test('is empty outside', () => expect(ringIn(square, [20, 20, 30, 30])).toHaveLength(0));
  test('fills the box from within a larger ring', () =>
    expect(size(ringIn(square, [2, 2, 5, 5]))).toBe(9));
});

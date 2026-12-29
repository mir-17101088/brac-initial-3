import { expect, test } from 'vitest';
import { around } from './near.ts';

test('keeps what lies within the circle, nearest first', () => {
  const points = [
    { id: 'far', x: 60, y: 0 }, // about 29 km
    { id: 'b', x: 10, y: 0 }, // about 4.9 km
    { id: 'a', x: 0, y: 4 }, // about 2 km
  ];
  const near = around(points, { x: 0, y: 0 }, 5);
  expect(near.map((n) => n.point.id)).toEqual(['a', 'b']);
  expect(near[0]!.km).toBeCloseTo(1.96, 2);
});

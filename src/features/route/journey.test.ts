import { describe, expect, test } from 'vitest';
import { crossed, googleMaps, hoursText, passed } from './journey.ts';

// A straight road, 100 map units long (about 49 km).
const line = Float32Array.from([0, 0, 50, 0, 100, 0]);

describe('passed', () => {
  test('keeps places close to the line, in travel order', () => {
    const places = [
      { x: 80, y: 2 },
      { x: 20, y: -3 },
      { x: 40, y: 30 },
      { x: 104, y: 0 },
    ];
    const met = passed(line, places, 2); // 2 km is 4.09 units
    expect(met.map((m) => m.i)).toEqual([1, 0, 3]);
    expect(met[0]!.at).toBeCloseTo(0.2);
    expect(met[2]!.at).toBe(1);
  });
});

test('crossed lists each district once, where the line first enters it', () => {
  const steps = Float32Array.from(Array.from({ length: 26 }, (_, i) => [i * 4, 0]).flat());
  const found = crossed(steps, (x) => (x < 30 ? 'a' : x < 60 ? 'b' : 'a'));
  expect(found.map((d) => d.id)).toEqual(['a', 'b']);
  expect(found[1]!.at).toBeCloseTo(0.32);
});

test('hours read as a range', () => {
  expect(hoursText([3, 4.5])).toBe('প্রায় তিন থেকে সাড়ে চার ঘণ্টা');
  expect(hoursText([0.5, 1])).toBe('প্রায় আধা থেকে এক ঘণ্টা');
  expect(hoursText([1.5, 2.5])).toBe('প্রায় দেড় থেকে আড়াই ঘণ্টা');
  expect(hoursText([2, 2])).toBe('প্রায় দুই ঘণ্টা');
  expect(hoursText([13.5, 18])).toBe('প্রায় সাড়ে ১৩ থেকে ১৮ ঘণ্টা');
});

test('the Google Maps link carries both ends', () => {
  expect(googleMaps({ x: 364.3, y: 693.2 }, { x: 375.3, y: 925.2 }, 'road')).toMatch(
    /origin=23\.68\d+%2C89\.69\d+&destination=22\.67\d+%2C89\.7\d+&travelmode=driving$/,
  );
});

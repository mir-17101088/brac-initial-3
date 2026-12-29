import { expect, test } from 'vitest';
import { gapLine } from './gap.ts';

const row = (rank: number, points: number, me = false) => ({ rank, points, me });

test('names the next place up and the points it takes', () => {
  const rows = [row(1, 23), row(2, 21), row(2, 21), row(4, 19)];
  expect(gapLine(row(5, 18, true), rows)).toBe('আর ১ পয়েন্ট পেলে ৪ নম্বরে উঠবেন।');
  expect(gapLine(row(2, 21, true), rows)).toBe('আর ২ পয়েন্ট পেলে ১ নম্বরে উঠবেন।');
  expect(gapLine(row(1, 25, true), rows)).toBe('আপনি এখন সবার আগে।');
});

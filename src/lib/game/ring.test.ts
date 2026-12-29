import { expect, test } from 'vitest';
import { clueNumber, ringState } from './ring.ts';

const round = (points_now: number, status: 'open' | 'solved' | 'missed' = 'open') => ({
  status,
  points_now,
  wrong: [],
});

test('not played yet: no arcs, and the reminder dot', () => {
  expect(ringState(round(5))).toMatchObject({ arcs: 0, state: 'fresh', label: 'আজকের খেলা বাকি' });
});
test('one arc for every clue that is open', () => {
  expect(ringState(round(4)).arcs).toBe(2);
  expect(ringState(round(1)).arcs).toBe(5);
  expect(clueNumber(round(1))).toBe(5);
});
test('solved fills the ring, missed leaves it empty', () => {
  expect(ringState(round(0, 'solved'))).toMatchObject({ arcs: 5, state: 'solved' });
  expect(ringState(round(0, 'missed'))).toMatchObject({ arcs: 0, state: 'missed' });
});
test('while the round loads nothing is claimed', () => {
  expect(ringState(undefined).label).toBe('');
});

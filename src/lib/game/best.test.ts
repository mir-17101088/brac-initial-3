import { beforeEach, expect, test } from 'vitest';
import { keepBest, readBest } from './best.ts';

beforeEach(() => localStorage.clear());

test('more districts beat fewer, fewer kilometres beat more', () => {
  expect(readBest()).toEqual({});
  expect(keepBest('dash', 7)).toBe(true);
  expect(keepBest('dash', 7)).toBe(false);
  expect(keepBest('dash', 9)).toBe(true);
  expect(keepBest('far', 40)).toBe(true);
  expect(keepBest('far', 55)).toBe(false);
  expect(readBest()).toEqual({ dash: 9, far: 40 });
});

test('broken storage counts as no score', () => {
  localStorage.setItem('bd.game.best', '{nope');
  expect(readBest()).toEqual({});
});

import { beforeEach, expect, test } from 'vitest';
import { seeded } from '../../lib/game/random.ts';
import { drawDistrict } from './dash.ts';
import { average, verdict } from './far.ts';

beforeEach(() => localStorage.clear());

test('the 60-second game asks big districts first, none twice, and goes on with new ones', () => {
  const list = Array.from({ length: 64 }, (_, i) => ({ id: String(i), size: 64 - i }));
  const options = { rng: seeded('dash') };
  const game = (length: number) => {
    const asked: string[] = [];
    while (asked.length < length) {
      const id = drawDistrict(list, asked, options);
      if (id === undefined) break;
      asked.push(id);
    }
    return asked;
  };
  const first = game(14);
  const second = game(14);
  expect(new Set([...first, ...second]).size).toBe(28);
  const whole = game(99);
  expect(new Set(whole).size).toBe(64);
  expect(whole.slice(0, 28).every((id) => Number(id) < 28)).toBe(true);
  expect(whole.slice(50).every((id) => Number(id) >= 50)).toBe(true);
});

test('a guess within a tenth counts as close; otherwise it says how far off, and which way', () => {
  expect(verdict(200, 185)).toBe('একদম কাছাকাছি!');
  expect(verdict(200, 160)).toBe('আপনি ৪০ কিমি কম বলেছেন।');
  expect(verdict(200, 260)).toBe('আপনি ৬০ কিমি বেশি বলেছেন।');
  expect(average([10, 20, 33])).toBe(21);
});

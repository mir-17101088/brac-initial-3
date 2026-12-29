import { describe, expect, test } from 'vitest';
import type { Atlas, AtlasDistrict } from '../../api/index.ts';
import { pickNext, reasonFor } from './reason.ts';

const d = (id: string, more: Partial<AtlasDistrict> = {}) =>
  ({
    id,
    name: `জেলা ${id}`,
    neighbours: [],
    points_by_type: {},
    point_total: 12,
    ...more,
  }) as unknown as AtlasDistrict;
const atlas = (districts: AtlasDistrict[]) =>
  ({
    districts,
    landscapes: [
      { id: 'haor', district_ids: ['1'] },
      { id: 'char', district_ids: ['2'] },
    ],
  }) as unknown as Atlas;

describe('reasonFor', () => {
  test('a landscape comes first, then a visited neighbour, then a rare service, then the count', () => {
    const list = [
      d('1', { neighbours: ['9'] }),
      d('2', { neighbours: ['9'], points_by_type: { aarong: 1 } }),
      d('3', { points_by_type: { aarong: 1 } }),
      d('4'),
      d('9'),
    ];
    const seen = new Set(['9']);
    const say = (i: number) => reasonFor(list[i]!, atlas(list), seen);
    expect(say(0)).toBe('হাওরের জেলা।');
    expect(say(1)).toBe('জেলা 9 জেলার পাশেই, অথচ এখনো যাননি।'); // no verified list of char districts
    expect(say(2)).toBe('এখানে আড়ং আছে।');
    expect(say(3)).toBe('এখানে ব্র্যাকের ১২টি কেন্দ্র আছে।');
  });
});

describe('pickNext', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  test('leaves out what was just shown, unless nothing else is left', () => {
    expect(pickNext(list, ['a', 'b'], () => 0)?.id).toBe('c');
    expect(pickNext([{ id: 'a' }], ['a'], () => 0)?.id).toBe('a');
    expect(pickNext([], [])).toBeUndefined();
  });
});

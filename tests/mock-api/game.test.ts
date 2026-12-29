// The daily game as the back end must run it: order, clue sets, lit area, and what a reply may say.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { litArea, schedule, GAP } from '../../src/lib/game/schedule.ts';

interface Bank {
  daily_sets: number;
  districts: {
    district_id: string;
    clues: { id: string; tier: number; kind: string; text: string }[];
    facts: { text: string }[];
    sets: number[][];
  }[];
}
interface Atlas {
  districts: { id: string; name: string; label: [number, number] }[];
}
const read = <T>(name: string): T =>
  JSON.parse(readFileSync(`mocks/fixtures/atlas/${name}`, 'utf8')) as T;
const bank = read<Bank>('clue-bank.json');
const atlas = read<Atlas>('atlas.json');
const ids = bank.districts.map((d) => d.district_id);

test('every cycle holds all 64 districts, and none comes back within 20 days', () => {
  for (const secret of ['a', 'b', 'c', 'd']) {
    const order = schedule(ids, secret);
    const days = Array.from({ length: 12 }, (_, c) => order(c)).flat();
    for (let c = 0; c < 12; c++) expect(new Set(days.slice(c * 64, c * 64 + 64)).size).toBe(64);
    const last = new Map<string, number>();
    days.forEach((id, day) => {
      if (last.has(id)) expect(day - last.get(id)!).toBeGreaterThan(GAP);
      last.set(id, day);
    });
  }
});

test('768 days pass before a clue set comes back', () => {
  const order = schedule(ids, 'demo');
  const seen = new Set<string>();
  for (let day = 0; day < 64 * bank.daily_sets; day++) {
    const cycle = Math.floor(day / 64);
    const d = bank.districts.find((x) => x.district_id === order(cycle)[day % 64])!;
    seen.add(d.sets[cycle]!.map((i) => d.clues[i]!.id).join());
  }
  expect(seen.size).toBe(768);
});

test('a set has four clues of four kinds, hardest first, and no clue names its district', () => {
  for (const d of bank.districts) {
    const name = atlas.districts.find((x) => x.id === d.district_id)!.name;
    d.clues.forEach((c) => expect(c.text).not.toContain(name));
    expect(new Set(d.sets.map(String)).size).toBe(bank.daily_sets * 2);
    for (const set of d.sets) {
      const clues = set.map((i) => d.clues[i]!);
      expect(clues.map((c) => c.tier)).toEqual([1, 2, 3, 4]);
      expect(new Set(clues.map((c) => c.kind)).size).toBe(4);
    }
  }
});

test('the lit part shrinks around the answer and is the same for every district in it', () => {
  const spots = atlas.districts.map((d) => ({ id: d.id, x: d.label[0], y: d.label[1] }));
  for (const answer of ids) {
    let before = ids;
    [64, 32, 16, 8, 4].forEach((size, step) => {
      const lit = litArea(spots, answer, step, `round ${answer}`);
      expect(lit).toHaveLength(size);
      expect(lit).toContain(answer);
      expect(lit.every((id) => before.includes(id))).toBe(true);
      lit.forEach((id) => expect(litArea(spots, id, step, `round ${answer}`)).toEqual(lit));
      before = lit;
    });
  }
});

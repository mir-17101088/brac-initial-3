// Every kind of question with every district: four different options, and the facts behind them.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import {
  KINDS,
  LENGTH,
  makeQuestion,
  nextLevel,
  nextQuestion,
  type Level,
  type Question,
  type QuizData,
} from '../../src/features/play/quiz.ts';
import type { BagState } from '../../src/lib/game/bag.ts';
import { seeded } from '../../src/lib/game/random.ts';
import { playableUpazilas } from '../../src/lib/game/upazilas.ts';

const read = <T>(file: string): T =>
  JSON.parse(readFileSync(`mocks/fixtures/${file}`, 'utf8')) as T;
const atlas = read<QuizData['atlas']>('atlas/atlas.json');
const areas = read<{ upazilas: Parameters<typeof playableUpazilas>[0] }>('admin-areas.json');
const data: QuizData = {
  atlas,
  upazilas: playableUpazilas(areas.upazilas, atlas.districts),
  facts: JSON.parse(readFileSync('src/features/play/facts.json', 'utf8')) as QuizData['facts'],
};
const byName = new Map(atlas.districts.map((d) => [d.name, d]));

test('every template with every subject on every level has one right answer', () => {
  const rng = seeded('all');
  const made = new Map<string, number>();
  const kinds = KINDS.filter((k) => k.subjects(data).length);
  expect(kinds.length).toBeGreaterThanOrEqual(12);
  for (const kind of kinds)
    for (const subject of kind.subjects(data))
      for (const level of [1, 2, 3, 4] as Level[]) {
        const q = makeQuestion(kind, subject, data, level, rng);
        if (!q) continue;
        made.set(kind.id, (made.get(kind.id) ?? 0) + 1);
        expect(new Set(q.options.map((o) => o.text)).size).toBe(4);
        const good = byName.get(q.options[q.right]!.text);
        const bad = q.options.filter((_, i) => i !== q.right).map((o) => byName.get(o.text));
        if (kind.id === 'more-centres')
          bad.forEach((b) => expect(b!.point_total).toBeLessThan(good!.point_total));
        if (kind.id === 'neighbour') {
          const x = atlas.districts.find((d) => d.id === subject)!;
          expect(x.neighbours).toContain(good!.id);
          bad.forEach((b) => expect(x.neighbours).not.toContain(b!.id));
        }
        if (kind.id === 'not-neighbour') {
          const x = atlas.districts.find((d) => d.id === subject)!;
          expect(x.neighbours).not.toContain(good!.id);
          bad.forEach((b) => expect(x.neighbours).toContain(b!.id));
        }
        if (kind.id === 'north')
          bad.forEach((b) => expect(b!.label[1]).toBeGreaterThan(good!.label[1]!));
      }
  for (const kind of kinds) expect(made.get(kind.id) ?? 0, kind.id).toBeGreaterThan(0);
});

test('a game never asks one kind twice in a row, and nothing twice in 20 games', () => {
  const kept = new Map<string, BagState>();
  const store = {
    read: (n: string) => kept.get(n),
    write: (n: string, s: BagState) => void kept.set(n, s),
  };
  const options = { rng: seeded('games'), store };
  const seen = new Set<string>();
  for (let game = 0; game < 20; game++) {
    const asked: Question[] = [];
    while (asked.length < LENGTH) asked.push(nextQuestion(data, asked, 2, options));
    asked.forEach((q, i) => i && expect(q.kind).not.toBe(asked[i - 1]!.kind));
    asked
      .filter((q) => q.kind !== 'not-in-division')
      .forEach((q) => {
        expect(seen.has(q.key), q.key).toBe(false);
        seen.add(q.key);
      });
  }
});

test('two right make it harder, one wrong easier', () => {
  expect(nextLevel(1, [true, true])).toBe(2);
  expect(nextLevel(2, [true, true, true])).toBe(2);
  expect(nextLevel(3, [true, false])).toBe(2);
  expect(nextLevel(1, [false])).toBe(1);
});

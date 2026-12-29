import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { pickPair, ROUNDS } from '../../src/features/play/far.ts';
import { seeded } from '../../src/lib/game/random.ts';
import { readNetwork } from '../../src/lib/travel/index.ts';

test('"How far?" asks farther and farther pairs, and no town twice in a game', () => {
  const net = readNetwork(
    JSON.parse(readFileSync('public/geo/travel.json', 'utf8')) as Parameters<typeof readNetwork>[0],
  );
  const options = { rng: seeded('far') };
  for (let game = 0; game < 6; game++) {
    const used: string[] = [];
    const km: number[] = [];
    for (let i = 0; i < ROUNDS; i++) {
      const p = pickPair(net, used, options)!;
      used.push(p.from, p.to);
      km.push(p.plan.km);
    }
    expect(new Set(used).size).toBe(ROUNDS * 2);
    expect(km[0]!).toBeLessThan(km[4]!);
  }
});

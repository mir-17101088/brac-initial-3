// Writes the clue bank of the daily game: node data-pipeline/game/build-clues.ts
// Input: our own data (places.ts), the six hand-written sets (clues.json) and, when it is there,
// content/district-facts.json. Every data clue is proven here before it is written.
import { existsSync } from 'node:fs';
import { bn } from '../../src/lib/format/index.ts';
import { seeded } from '../../src/lib/game/random.ts';
import { writeJson } from '../lib/io.ts';
import { country, statementsFor, tierOf, trueFor, type Statement } from './clues.ts';
import { readJson, readPlaces, type PlaceFacts } from './places.ts';

export interface BankClue {
  id: string;
  /** 1 is said first and leaves the most districts. */
  tier: 1 | 2 | 3 | 4;
  kind: string;
  text: string;
  /** For how many of the 64 it is true; null where only the source can tell. */
  true_for: number | null;
  source: { title: string; url: string } | null;
}
export interface BankDistrict {
  district_id: string;
  clues: BankClue[];
  /** Said after the answer. */
  facts: { text: string; source: BankClue['source'] }[];
  /** Four places in `clues`, tier 1 to 4. The first half is for the daily game, the rest for practice. */
  sets: number[][];
}
export interface ClueBank {
  version: 1;
  /** How many of each district's sets belong to the daily game. */
  daily_sets: number;
  districts: BankDistrict[];
}
interface Sourced {
  district_id: string;
  bn: string;
  kind: string;
  tier: number;
  source_title: string;
  source_url: string;
  shared_with?: string[];
  confidence: string;
}
interface Hand {
  district_id: string;
  clues: string[];
  fact: string;
}

const SETS = 24;
const TRIES = 400;
/** Two clues of one family in a set would say the same thing twice. */
const family = (kind: string) => (kind === 'division-size' ? 'division' : kind);

function pickSets(
  clues: BankClue[],
  tests: (Statement['test'] | null)[],
  places: PlaceFacts[],
): number[][] {
  const rng = seeded(`sets ${clues[0]!.id}`);
  const tiers = [1, 2, 3, 4].map((t) => clues.flatMap((c, i) => (c.tier === t ? [i] : [])));
  const uses = clues.map(() => 0);
  const sets: number[][] = [];
  const seen = new Set<string>();
  const left = (set: number[]) =>
    places.filter((p) => set.every((i) => !tests[i] || tests[i](p) !== 'no')).length;
  while (sets.length < SETS) {
    let best: number[] | undefined;
    let least = Infinity;
    for (let t = 0; t < TRIES; t++) {
      const set = tiers.map((pool) => rng.pick(pool));
      if (seen.has(set.join()) || new Set(set.map((i) => family(clues[i]!.kind))).size < 4)
        continue;
      const last = sets[sets.length - 1] ?? [];
      const cost =
        set.reduce((s, i) => s + uses[i]! * 3 + (last.includes(i) ? 40 : 0), 0) +
        (left(set) - 1) * 6 +
        (left(set.slice(0, 2)) < 3 ? 10 : 0) +
        (set.some((i) => !tests[i]) ? 0 : 5);
      if (cost < least) [least, best] = [cost, set];
    }
    if (!best) break;
    best.forEach((i) => uses[i]!++);
    seen.add(best.join());
    sets.push(best);
  }
  return sets;
}

export function buildBank(): ClueBank {
  const places = readPlaces();
  const all = country(places);
  const hand = readJson<Hand[]>('mocks/fixtures/atlas/clues.json');
  const file = 'content/district-facts.json';
  const sourced = existsSync(new URL(`../../${file}`, import.meta.url))
    ? readJson<Sourced[]>(file)
    : [];
  const districts = places.map((p): BankDistrict => {
    const clues: BankClue[] = [];
    const tests: (Statement['test'] | null)[] = [];
    const add = (c: Omit<BankClue, 'id'>, test: Statement['test'] | null) => {
      if (c.text.includes(p.name)) return;
      clues.push({ id: `${p.id}-${clues.length + 1}`, ...c });
      tests.push(test);
    };
    statementsFor(p, all).forEach((s) => {
      if (s.test(p) !== 'yes') throw new Error(`Not true of ${p.slug}: ${s.text}`);
      const count = trueFor(s, all);
      add(
        { tier: tierOf(count), kind: s.kind, text: s.text, true_for: count, source: null },
        s.test,
      );
    });
    const own = hand.find((h) => h.district_id === p.id);
    own?.clues.forEach((text, i) =>
      add(
        { tier: (i + 1) as 1, kind: `written-${i + 1}`, text, true_for: null, source: null },
        null,
      ),
    );
    // Only what the research could prove: the rest stays out of a game that scores.
    const mine = sourced.filter((f) => f.district_id === p.id && f.confidence === 'high');
    const link = (f: Sourced) => ({ title: f.source_title, url: f.source_url });
    mine.forEach((f) =>
      add(
        {
          tier: f.tier as 1,
          kind: f.kind,
          text: f.bn,
          true_for: 1 + (f.shared_with?.length ?? 0),
          source: link(f),
        },
        null,
      ),
    );
    const plain = `এ জেলার পাশে ${bn(p.neighbours.length)}টি জেলা, আর ব্র্যাকের তালিকায় কেন্দ্র ${bn(p.total)}টি।`;
    return {
      district_id: p.id,
      clues,
      facts: [
        ...(own ? [{ text: own.fact, source: null }] : []),
        ...mine.map((f) => ({ text: f.bn, source: link(f) })),
        { text: plain, source: null },
      ],
      sets: pickSets(clues, tests, places),
    };
  });
  return { version: 1, daily_sets: SETS / 2, districts };
}

if (process.argv[1]?.endsWith('build-clues.ts')) {
  const bank = buildBank();
  const out = new URL('../../mocks/fixtures/atlas/clue-bank.json', import.meta.url);
  const size = writeJson(decodeURIComponent(out.pathname.replace(/^\/(?=\w:)/, '')), bank);
  const clues = bank.districts.reduce((s, d) => s + d.clues.length, 0);
  const sets = bank.districts.map((d) => d.sets.length);
  console.log(
    `${clues} clues, sets per district ${Math.min(...sets)}-${Math.max(...sets)}, ${size} bytes`,
  );
}

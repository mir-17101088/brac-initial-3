// The quiz: questions made on the phone from the atlas, the upazila list and sourced facts. Each kind
// has a bag of subjects, so nothing comes back until all of its questions have been asked.
import type { Schema } from '../../api/index.ts';
import { bn } from '../../lib/format/index.ts';
import { openBag, type BagOptions } from '../../lib/game/bag.ts';
import { chance, type Rng } from '../../lib/game/random.ts';

type Atlas = Schema<'Atlas'>;
type District = Atlas['districts'][number];
export type Level = 1 | 2 | 3 | 4;
export const LENGTH = 10;

export interface GameFact {
  id: string;
  district_id: string | null;
  text: string;
  ask: string | null;
  answer: string | null;
  wrong: readonly string[];
  also: readonly string[];
  source: { title: string; url: string };
}
export interface QuizData {
  atlas: Atlas;
  upazilas: ReadonlyMap<string, readonly string[]>;
  facts: readonly GameFact[];
}
export interface Option {
  text: string;
  /** Shown as an outline instead of words. */
  outline?: string;
}
export interface Question {
  key: string;
  kind: string;
  ask: string;
  /** The district whose outline stands above the question. */
  show?: string;
  options: Option[];
  right: number;
  /** One true line for after the answer. */
  teach: string;
  district: string | null;
  source: { title: string; url: string } | null;
}
type Draft = Omit<Question, 'key' | 'kind' | 'options' | 'right' | 'source'> & {
  good: Option;
  bad: Option[];
  source?: Question['source'];
};
interface Kind {
  id: string;
  subjects: (d: QuizData) => string[];
  make: (subject: string, d: QuizData, level: Level, rng: Rng) => Draft | null;
}

const apart = (a: District, b: District) =>
  Math.hypot(a.label[0]! - b.label[0]!, a.label[1]! - b.label[1]!);
const of = (d: QuizData, id: string) => d.atlas.districts.find((x) => x.id === id)!;
const named = (x: District): Option => ({ text: x.name });
/** The better the player, the nearer the wrong districts are to the right one. */
function near(
  list: readonly District[],
  to: District,
  n: number,
  level: Level,
  rng: Rng,
): District[] {
  const by = list.slice().sort((a, b) => apart(a, to) - apart(b, to));
  const pool = by.slice(0, Math.max(n + 2, Math.ceil(by.length / [1, 2, 4, 6][level - 1]!)));
  return rng.shuffle(pool).slice(0, n);
}
const all = (d: QuizData) => d.atlas.districts.map((x) => x.id);
const divisionOf = (d: QuizData, x: District) =>
  d.atlas.divisions.find((v) => v.id === x.division_id)!;
const count = (x: District, type: string) =>
  (x.points_by_type as Readonly<Record<string, number>>)[type] ?? 0;
/** Numbers around the right one, never close enough to argue about. */
function numbers(right: number, level: Level, rng: Rng, least = 1): Option[] {
  const step = Math.max(least, Math.round(right * [0.5, 0.35, 0.25, 0.2][level - 1]!));
  const list = [-3, -2, -1, 1, 2, 3].map((k) => right + k * step).filter((n) => n > 0);
  return rng
    .shuffle(list)
    .slice(0, 3)
    .map((n) => ({ text: bn(n) }));
}

export const KINDS: readonly Kind[] = [
  {
    id: 'outline',
    subjects: all,
    make: (id, d, level, rng) => {
      const x = of(d, id);
      const others = d.atlas.districts.filter((o) => o !== x);
      return {
        ask: 'এটি কোন জেলার আকৃতি?',
        show: id,
        good: named(x),
        bad: near(others, x, 3, level, rng).map(named),
        teach: `এটি ${x.name}, ${divisionOf(d, x).name} বিভাগের জেলা।`,
        district: id,
      };
    },
  },
  {
    id: 'shape',
    subjects: all,
    make: (id, d, level, rng) => {
      const x = of(d, id);
      const shape = (o: District): Option => ({ text: o.name, outline: o.id });
      const others = d.atlas.districts.filter((o) => o !== x);
      return {
        ask: `কোনটি ${x.name} জেলার আকৃতি?`,
        good: shape(x),
        bad: near(others, x, 3, level, rng).map(shape),
        teach: `${x.name} জেলার পাশে ${bn(x.neighbours.length)}টি জেলা।`,
        district: id,
      };
    },
  },
  {
    id: 'neighbour',
    subjects: all,
    make: (id, d, level, rng) => {
      const x = of(d, id);
      const far = d.atlas.districts.filter((o) => o !== x && !x.neighbours.includes(o.id));
      return {
        ask: `কোনটি ${x.name} জেলার পাশের জেলা?`,
        good: named(of(d, rng.pick(x.neighbours))),
        bad: near(far, x, 3, level, rng).map(named),
        teach: `${x.name} জেলার পাশে: ${x.neighbours.map((n) => of(d, n).name).join(', ')}।`,
        district: id,
      };
    },
  },
  {
    id: 'not-neighbour',
    subjects: (d) => d.atlas.districts.filter((x) => x.neighbours.length >= 3).map((x) => x.id),
    make: (id, d, level, rng) => {
      const x = of(d, id);
      const far = d.atlas.districts.filter((o) => o !== x && !x.neighbours.includes(o.id));
      return {
        ask: `কোনটি ${x.name} জেলার পাশের জেলা নয়?`,
        good: named(near(far, x, 1, level, rng)[0]!),
        bad: rng
          .shuffle(x.neighbours)
          .slice(0, 3)
          .map((n) => named(of(d, n))),
        teach: `${x.name} জেলার পাশে: ${x.neighbours.map((n) => of(d, n).name).join(', ')}।`,
        district: id,
      };
    },
  },
  {
    id: 'more-centres',
    subjects: (d) => d.atlas.districts.filter((x) => x.point_total >= 40).map((x) => x.id),
    make: (id, d, level, rng) => {
      const x = of(d, id);
      const most = x.point_total * [0.5, 0.65, 0.75, 0.85][level - 1]!;
      const less = d.atlas.districts.filter((o) => o.point_total <= most);
      if (less.length < 3) return null;
      const bad = less.sort((a, b) => b.point_total - a.point_total).slice(0, 12);
      return {
        ask: 'কোন জেলায় ব্র্যাকের কেন্দ্র সবচেয়ে বেশি?',
        good: named(x),
        bad: rng.shuffle(bad).slice(0, 3).map(named),
        teach: `ব্র্যাকের তালিকায় ${x.name} জেলায় ${bn(x.point_total)}টি কেন্দ্র।`,
        district: id,
      };
    },
  },
  {
    id: 'how-many',
    subjects: all,
    make: (id, d, level, rng) => {
      const x = of(d, id);
      return {
        ask: `ব্র্যাকের তালিকায় ${x.name} জেলায় কয়টি কেন্দ্র?`,
        good: { text: bn(x.point_total) },
        bad: numbers(x.point_total, level, rng, 4),
        teach: `${x.name} জেলায় ব্র্যাকের ${bn(x.point_total)}টি কেন্দ্র।`,
        district: id,
      };
    },
  },
  {
    id: 'missing-type',
    subjects: (d) =>
      d.atlas.districts
        .filter(
          (x) => d.atlas.point_types.filter((t) => t.id !== 'other' && count(x, t.id)).length >= 3,
        )
        .map((x) => x.id),
    make: (id, d, _level, rng) => {
      const x = of(d, id);
      const types = d.atlas.point_types.filter((t) => t.id !== 'other');
      const none = types.filter((t) => !count(x, t.id));
      if (!none.length) return null;
      return {
        ask: `ব্র্যাকের তালিকায় ${x.name} জেলায় কোনটি নেই?`,
        good: { text: rng.pick(none).name },
        bad: rng
          .shuffle(types.filter((t) => count(x, t.id)))
          .slice(0, 3)
          .map((t) => ({ text: t.name })),
        teach: `${x.name} জেলায় ব্র্যাকের ${bn(x.point_total)}টি কেন্দ্র।`,
        district: id,
      };
    },
  },
  {
    id: 'division',
    subjects: (d) =>
      d.atlas.districts.filter((x) => divisionOf(d, x).name !== x.name).map((x) => x.id),
    make: (id, d, _level, rng) => {
      const x = of(d, id);
      const right = divisionOf(d, x);
      return {
        ask: `${x.name} জেলা কোন বিভাগে?`,
        good: { text: right.name },
        bad: rng
          .shuffle(d.atlas.divisions.filter((v) => v !== right))
          .slice(0, 3)
          .map((v) => ({ text: v.name })),
        teach: `${right.name} বিভাগে ${bn(right.district_ids.length)}টি জেলা।`,
        district: id,
      };
    },
  },
  {
    id: 'not-in-division',
    subjects: (d) => d.atlas.divisions.map((v) => v.id),
    make: (id, d, level, rng) => {
      const v = d.atlas.divisions.find((o) => o.id === id)!;
      const inside = rng
        .shuffle(v.district_ids)
        .slice(0, 3)
        .map((i) => of(d, i));
      const out = d.atlas.districts.filter((x) => x.division_id !== id);
      const good = near(out, inside[0]!, 1, level, rng)[0]!;
      return {
        ask: `কোন জেলাটি ${v.name} বিভাগে নয়?`,
        good: named(good),
        bad: inside.map(named),
        teach: `${good.name} জেলা ${divisionOf(d, good).name} বিভাগে।`,
        district: good.id,
      };
    },
  },
  {
    id: 'upazila-home',
    subjects: (d) => [...d.upazilas].flatMap(([id, list]) => list.map((_, i) => `${id}:${i}`)),
    make: (key, d, level, rng) => {
      const [id, i] = key.split(':');
      const x = of(d, id!);
      const name = d.upazilas.get(id!)![Number(i)]!;
      const others = d.atlas.districts.filter((o) => o !== x);
      return {
        ask: `${name} উপজেলা কোন জেলায়?`,
        good: named(x),
        bad: near(others, x, 3, level, rng).map(named),
        teach: `${name} ${x.name} জেলার উপজেলা।`,
        district: x.id,
      };
    },
  },
  {
    id: 'upazila-of',
    subjects: (d) => [...d.upazilas].filter(([, list]) => list.length).map(([id]) => id),
    make: (id, d, level, rng) => {
      const x = of(d, id);
      const others = d.atlas.districts.filter((o) => o !== x && d.upazilas.get(o.id)?.length);
      const good = rng.pick(d.upazilas.get(id)!);
      return {
        ask: `কোন উপজেলাটি ${x.name} জেলায়?`,
        good: { text: good },
        bad: near(others, x, 3, level, rng).map((o) => ({ text: rng.pick(d.upazilas.get(o.id)!) })),
        teach: `${good} ${x.name} জেলার উপজেলা।`,
        district: id,
      };
    },
  },
  {
    id: 'nearest',
    subjects: all,
    make: (id, d, level, rng) => {
      const x = of(d, id);
      const by = d.atlas.districts.filter((o) => o !== x).sort((a, b) => apart(a, x) - apart(b, x));
      const good = rng.pick(by.slice(0, 3));
      const margin = [2, 1.7, 1.5, 1.35][level - 1]!;
      const far = by.filter((o) => apart(o, x) > apart(good, x) * margin).slice(0, 12);
      return {
        ask: `কোন জেলাটি ${x.name} জেলার সবচেয়ে কাছে?`,
        good: named(good),
        bad: rng.shuffle(far).slice(0, 3).map(named),
        teach: `চারটির মধ্যে ${good.name} ${x.name} জেলার সবচেয়ে কাছে।`,
        district: good.id,
      };
    },
  },
  {
    id: 'north',
    subjects: all,
    make: (id, d, level, rng) => {
      const x = of(d, id);
      const gap = [160, 110, 70, 45][level - 1]!;
      const south = d.atlas.districts.filter((o) => o.label[1]! > x.label[1]! + gap);
      if (south.length < 3) return null;
      return {
        ask: 'কোন জেলাটি সবচেয়ে উত্তরে?',
        good: named(x),
        bad: rng
          .shuffle(south.sort((a, b) => a.label[1]! - b.label[1]!).slice(0, 14))
          .slice(0, 3)
          .map(named),
        teach: `চারটির মধ্যে ${x.name} সবচেয়ে উত্তরে।`,
        district: id,
      };
    },
  },
  {
    id: 'upazila-count',
    subjects: (d) => d.atlas.districts.filter((x) => x.upazila_count !== null).map((x) => x.id),
    make: (id, d, level, rng) => {
      const x = of(d, id);
      return {
        ask: `${x.name} জেলায় উপজেলা কয়টি?`,
        good: { text: bn(x.upazila_count!) },
        bad: numbers(x.upazila_count!, level, rng, level > 2 ? 1 : 2),
        teach: `${x.name} জেলায় ${bn(x.upazila_count!)}টি উপজেলা।`,
        district: id,
      };
    },
  },
  {
    id: 'landscape',
    subjects: (d) => d.atlas.landscapes.flatMap((l) => l.district_ids.map((id) => `${l.id}:${id}`)),
    make: (key, d, level, rng) => {
      const [land, id] = key.split(':');
      const x = of(d, id!);
      const word = { haor: 'হাওরের', coast: 'উপকূলের', hills: 'পাহাড়ি' }[land!];
      const list = d.atlas.landscapes.find((l) => l.id === land)!.district_ids;
      if (!word) return null;
      const others = d.atlas.districts.filter((o) => !list.includes(o.id));
      return {
        ask: `সরকারি তালিকায় কোনটি ${word} জেলা?`,
        good: named(x),
        bad: near(others, x, 3, level, rng).map(named),
        teach: `${word} জেলা মোট ${bn(list.length)}টি, ${x.name} তার একটি।`,
        district: x.id,
      };
    },
  },
  {
    id: 'district-fact',
    subjects: (d) => d.facts.filter((f) => f.district_id && !f.ask).map((f) => f.id),
    make: (id, d, level, rng) => {
      const f = d.facts.find((o) => o.id === id)!;
      const x = of(d, f.district_id!);
      const others = d.atlas.districts.filter((o) => o !== x && !f.also.includes(o.id));
      return {
        ask: `কোন জেলার কথা? ${f.text}`,
        good: named(x),
        bad: near(others, x, 3, level, rng).map(named),
        teach: `${x.name}: ${f.text}`,
        district: x.id,
        source: f.source,
      };
    },
  },
  {
    id: 'brac-fact',
    subjects: (d) =>
      d.facts.filter((f) => f.ask && f.answer && f.wrong.length >= 3).map((f) => f.id),
    make: (id, d, _level, rng) => {
      const f = d.facts.find((o) => o.id === id)!;
      return {
        ask: f.ask!,
        good: { text: f.answer! },
        bad: rng
          .shuffle(f.wrong)
          .slice(0, 3)
          .map((text) => ({ text })),
        teach: f.text,
        district: f.district_id,
        source: f.source,
      };
    },
  },
];

/** One question of a kind, with its four options in a random order. */
export function makeQuestion(
  kind: Kind,
  subject: string,
  d: QuizData,
  level: Level,
  rng: Rng,
): Question | null {
  const draft = kind.make(subject, d, level, rng);
  if (!draft) return null;
  const { good, bad, source = null, ...rest } = draft;
  if (bad.length !== 3 || new Set([good, ...bad].map((o) => o.text)).size !== 4) return null;
  const options = rng.shuffle([good, ...bad]);
  return {
    ...rest,
    key: `${kind.id} ${subject}`,
    kind: kind.id,
    options,
    right: options.indexOf(good),
    source,
  };
}

/** The next question: never the kind that was just asked, and nothing twice until its bag is empty. */
export function nextQuestion(
  d: QuizData,
  asked: readonly Question[],
  level: Level,
  o: BagOptions = {},
): Question {
  const rng = o.rng ?? chance();
  const open = KINDS.filter((k) => k.subjects(d).length);
  const last = asked[asked.length - 1]?.kind;
  const kinds = openBag(
    'quiz',
    open.map((k) => k.id),
    { ...o, rest: 4 },
  );
  for (;;) {
    const id = kinds.draw((k) => (k === last ? 9 : asked.filter((q) => q.kind === k).length));
    const kind = open.find((k) => k.id === id)!;
    if (id === last) continue;
    const bag = openBag(`quiz.${id}`, kind.subjects(d), o);
    for (let i = 0; i < 6; i++) {
      const q = makeQuestion(kind, bag.draw(), d, level, rng);
      if (q) return q;
    }
  }
}

/** Two right in a row: harder. One wrong: a step easier. */
export function nextLevel(level: Level, answers: readonly boolean[]): Level {
  const [a, b] = answers.slice(-2);
  if (answers[answers.length - 1] === false) return Math.max(1, level - 1) as Level;
  return a && b && answers.length % 2 === 0 ? (Math.min(4, level + 1) as Level) : level;
}

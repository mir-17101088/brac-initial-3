// What belongs together in the story of BRAC. Only ids stand here: every word and figure comes
// from content/brac-facts.json, and only facts that BRAC's own pages agree on are told (`sure`).
import { fact, factsOf, type Fact } from '../../lib/brac-facts.ts';

/** `kind` of a step that lights every centre. */
export const ALL = 'all';

export interface Shown {
  /** Slug of the district that the sentence itself names. */
  place?: string;
  /** Kind of centre, as it stands today. */
  kind?: string;
}
export interface Step extends Shown {
  /** Null: today, from the app's own list of centres. */
  year: string | null;
  facts: readonly Fact[];
}

const step = (ids: readonly string[], shown: Shown = {}): Step => {
  const facts = ids.map(fact);
  return { year: facts[0]!.year, facts, ...shown };
};

export const YEARS: readonly Step[] = [
  step(['founded', 'first-place'], { place: 'sunamganj' }),
  step(['why-started', 'first-relief'], { place: 'sunamganj' }),
  step(['long-term-1974']),
  step(['aarong-start'], { place: 'dhaka', kind: 'aarong' }),
  step(['ors-1980', 'ors-reach']),
  step(['ayesha-abed-foundation'], { place: 'manikganj', kind: 'aaf' }),
  step(['schools-1985'], { kind: 'edu' }),
  step(['name-brac-1992']),
  step(['dairy-1998']),
  step(['university-2001', 'bank-2001'], { place: 'dhaka', kind: 'bank' }),
  step(['graduation-2002', 'afghanistan-2002']),
  step(['rohingya-2017'], { place: 'coxs-bazar' }),
  step(['reach-2025']),
  { year: null, facts: [], kind: ALL },
];

/** What else BRAC says about a topic, under its own sentence and figure. */
const MORE: Readonly<Record<string, readonly string[]>> = {
  founder: [
    'abed-born',
    'abed-studies',
    'abed-shell',
    'abed-1970',
    'abed-1971',
    'abed-magsaysay',
    'abed-food-prize',
    'abed-died',
    'abed-independence-award',
  ],
  microfinance: ['loans-to-women'],
  health: ['safe-delivery', 'tb-tests', 'ors-1980', 'ors-reach'],
  education: ['schools-1985', 'students-total'],
  'ultra-poor-graduation': ['graduation-2002', 'graduated-families'],
  rohingya: ['rohingya-2017'],
  aarong: ['aarong-start', 'ayesha-abed-foundation', 'aarong-record-2025'],
  'aarong-dairy': ['dairy-1998'],
};
export const moreOn = (id: string): readonly Fact[] => (MORE[id] ?? []).map(fact);

/** A topic whose own sentence names a district (for the founder: where he was born). */
export const PLACES: Readonly<Record<string, string>> = {
  founder: 'habiganj',
  rohingya: 'coxs-bazar',
  'local-partners-fund': 'coxs-bazar',
  'ayesha-abed-foundation': 'manikganj',
};

const told = (topic: 'field' | 'enterprise') => factsOf(topic).filter((f) => f.sure);
export const FIELDS = told('field');
export const ENTERPRISES = told('enterprise');

/** The topics before and after this one, round and round; undefined for one outside the two rows. */
export function neighbours(f: Fact): { before: Fact; after: Fact } | undefined {
  const row = f.topic === 'field' ? FIELDS : f.topic === 'enterprise' ? ENTERPRISES : [];
  const i = row.indexOf(f);
  if (i < 0) return undefined;
  return { before: row[(i + row.length - 1) % row.length]!, after: row[(i + 1) % row.length]! };
}

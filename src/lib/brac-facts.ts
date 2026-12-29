// What BRAC says about itself: content/brac-facts.json, read here and nowhere else, so that BRAC's
// own wording can replace it in one place. Every fact carries its source and, where BRAC gives one,
// its year. It stands in lib because home, the pages about BRAC and the quiz all read it.
import raw from '../../content/brac-facts.json';
import { formatMonthYear, toBnDigits } from './format/index.ts';

export type Topic =
  'beginnings' | 'milestone' | 'field' | 'enterprise' | 'reach' | 'value' | 'person';

export interface Fact {
  id: string;
  topic: Topic;
  title: string;
  /** One plain sentence. */
  text: string;
  /** The figure in words, "৭৯ লাখ মানুষ". */
  value: string | null;
  /** In Bangla digits; null when BRAC's page gives none. */
  year: string | null;
  source: string;
  url: string;
  /** The month in which we read it there, "ডিসেম্বর ২০২৬". */
  seen: string;
  /** False: BRAC's own pages disagree or the source is weaker (STATUS.md, "Known questions"). */
  sure: boolean;
}

/** "১ কোটি ৪৭ লাখ" stays on one line. */
const together = (s: string) =>
  s
    .replace(/([০-৯]) (?=কোটি|লাখ|হাজার|শতাংশ)/g, '$1\u00a0')
    .replace(/কোটি (?=[০-৯])/g, 'কোটি\u00a0');

const FACTS: readonly Fact[] = raw.map((f) => ({
  id: f.id,
  topic: f.topic as Topic,
  title: f.title_bn,
  text: together(f.bn),
  value: f.value_bn && together(f.value_bn),
  year: f.as_of && toBnDigits(f.as_of),
  source: f.source_title,
  url: f.source_url,
  seen: formatMonthYear(f.accessed.slice(0, 7), 'bn'),
  sure: f.confidence === 'high',
}));
const byId = new Map(FACTS.map((f) => [f.id, f]));

/** A fact that the code names. A missing one is a mistake in the file: the test finds it first. */
export function fact(id: string): Fact {
  const f = byId.get(id);
  if (!f) throw new Error(`No fact "${id}" in content/brac-facts.json`);
  return f;
}
export const factsOf = (topic: Topic): readonly Fact[] => FACTS.filter((f) => f.topic === topic);
/** A page address may ask for anything: undefined for what is not there. */
export const findFact = (id: string | undefined): Fact | undefined => byId.get(id ?? '');

/**
 * The year behind a figure, in words. Where BRAC's page gives none: when we read it there. Null
 * without a figure, or when the sentence or the figure names its year itself.
 */
export function asOf(f: Fact): string | null {
  if (!f.value || (f.year && `${f.text} ${f.value}`.includes(f.year))) return null;
  return f.year ? `${f.year} সালের হিসাব` : `ব্র্যাকের পাতায় দেখা, ${f.seen}`;
}

/** The fact that tells what a kind of centre is for (`id` of Atlas.point_types). */
const KIND_FACTS: Readonly<Record<string, string>> = {
  mf: 'microfinance',
  bank: 'bank-2001',
  health: 'health',
  edu: 'education',
  legal: 'legal',
  mig: 'migration',
  aarong: 'aarong',
  aaf: 'ayesha-abed-foundation',
  driving: 'road-safety',
  nursery: 'nursery',
};
export const kindFact = (kind: string): Fact | undefined => findFact(KIND_FACTS[kind]);
/** The kinds of centre that belong to a field of work or an enterprise. */
export const kindsFor = (id: string): readonly string[] =>
  Object.keys(KIND_FACTS).filter((k) => KIND_FACTS[k] === id);

/** In how many districts BRAC has this kind of centre. */
export const districtsWith = (
  kind: string,
  districts: readonly { points_by_type: Readonly<Record<string, number>> }[],
): number => districts.filter((d) => (d.points_by_type[kind] ?? 0) > 0).length;

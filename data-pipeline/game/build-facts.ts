// Turns the sourced BRAC facts into quiz questions: node data-pipeline/game/build-facts.ts
// A year is asked by leaving it out of the sentence, a programme by describing it, the rest is written
// out below. The script stops when a written answer no longer stands in the fact it belongs to.
// Questions that BRAC wrote itself (content/quiz-questions.json, from scripts/intake.py) go in as they are.
import type { GameFact } from '../../src/features/play/quiz.ts';
import { writeJson } from '../lib/io.ts';
import { readJson } from './places.ts';

interface BracFact {
  id: string;
  topic: string;
  bn: string;
  title_bn: string | null;
  value_bn: string | null;
  source_title: string;
  source_url: string;
  use: readonly string[];
}
/** By fact id: question, answer (word for word in the fact), wrong answers that are far away. */
const WRITTEN: Readonly<Record<string, readonly [string, string, string]>> = {
  founder: ['ব্র্যাক কে প্রতিষ্ঠা করেন?', 'স্যার ফজলে হাসান আবেদ', 'জয়নুল আবেদিন|স্যার জগদীশচন্দ্র বসু|কবি জসীমউদ্‌দীন'],
  'first-place': ['ব্র্যাকের প্রথম কাজ কোথায় শুরু হয়?', 'সুনামগঞ্জের শাল্লায়', 'কক্সবাজারের রামুতে|কুড়িগ্রামের চিলমারীতে|ভোলার মনপুরায়|রাজবাড়ীর পাংশায়'],
  'brac-day': ['ব্র্যাকের প্রতিষ্ঠাবার্ষিকী কবে?', '২১ মার্চ', '১৬ ডিসেম্বর|১ মে|৮ আগস্ট|১৪ এপ্রিল'],
  'ors-reach': ['প্রায় দশ বছরে খাওয়ার স্যালাইনের শিক্ষা কত পরিবারে পৌঁছায়?', '১ কোটি ৩০ লাখ', '৩ লাখ|২০ লাখ|৫ কোটি|৯ কোটি'],
  'ayesha-abed-foundation': ['আয়েশা আবেদ ফাউন্ডেশনের প্রথম কেন্দ্র কোথায় চালু হয়?', 'মানিকগঞ্জে', 'বরিশালে|সিলেটে|রংপুরে|খুলনায়'],
  'aarong-start': ['আড়ংয়ের প্রথম দোকান কোথায় খোলে?', 'ঢাকার শুক্রাবাদে', 'চট্টগ্রামের আগ্রাবাদে|সিলেটের জিন্দাবাজারে|খুলনার খালিশপুরে'],
  'afghanistan-2002': ['দেশের বাইরে ব্র্যাকের কাজ প্রথম কোন দেশে শুরু হয়?', 'আফগানিস্তান', 'নেপাল|শ্রীলঙ্কা|ভুটান|জাপান'],
  'covid-2020': ['করোনা মহামারির সময় ব্র্যাক কত মানুষের কাছে পৌঁছায়?', '৮ কোটি ১০ লাখ', '৮ লাখ|৯০ লাখ|২ কোটি|৩ কোটি ৫০ লাখ'],
  'reach-2025': ['২০২৫ সালে দেশের প্রায় কত মানুষ ব্র্যাকের সহায়তা পেয়েছেন?', '২ কোটি ৬০ লাখ', '৫ লাখ|৫০ লাখ|৭ কোটি|১২ কোটি'],
  'women-2025': ['২০২৫ সালে কত নারী ব্র্যাকের সহায়তা পেয়েছেন?', '১ কোটি ৯০ লাখ', '৪ লাখ|৩০ লাখ|৭০ লাখ|৬ কোটি'],
  'loans-to-women': ['২০২৫ সালে ব্র্যাকের ক্ষুদ্রঋণের কত ভাগ নিয়েছেন নারীরা?', '৮৯ শতাংশ', '১২ শতাংশ|৩৫ শতাংশ|৫০ শতাংশ|৬৪ শতাংশ'],
  'students-total': ['ব্র্যাকের প্রাক-প্রাথমিক ও প্রাথমিক স্কুল শেষ করেছে প্রায় কত শিশু?', '১ কোটি ৪৭ লাখ', '২ লাখ|১৫ লাখ|৫০ লাখ|৯ কোটি'],
  'graduated-families': ['দেশে এ পর্যন্ত প্রায় কত পরিবার অতিদারিদ্র্য থেকে বেরিয়ে এসেছে?', '২৪ লাখ', '২৪ হাজার|২ লাখ|২ কোটি|৭ লাখ'],
  'world-reach': ['এশিয়া ও আফ্রিকায় ব্র্যাক এ পর্যন্ত প্রায় কত মানুষের কাছে পৌঁছেছে?', '১৪ কোটি ৫০ লাখ', '৩০ লাখ|২ কোটি|৫ কোটি|৯০ কোটি'],
  'own-income': ['দেশে ব্র্যাকের উন্নয়নকাজের কত ভাগ খরচ আসে নিজের আয় থেকে?', '৯০ শতাংশ', '১০ শতাংশ|৩০ শতাংশ|৫৫ শতাংশ|৭০ শতাংশ'],
  staff: ['সারা বিশ্বে ব্র্যাকে প্রায় কত মানুষ কাজ করেন?', '১ লাখ', '৫ হাজার|২০ হাজার|৫ লাখ|১০ লাখ'],
  'abed-born': ['ফজলে হাসান আবেদের জন্ম কোথায়?', 'হবিগঞ্জের বানিয়াচংয়ে', 'রাজবাড়ীর পাংশায়|দিনাজপুরের বিরামপুরে|বাগেরহাটের রামপালে|ফেনীর সোনাগাজীতে'],
}; // prettier-ignore
/** Work that overlaps: one is never a wrong answer for the other. */
const ALIKE = [
  'health healthcare wash disability-inclusion',
  'rohingya disaster integrated-development climate wash urban-development',
  'gender-justice legal safer-workplaces',
  'ultra-poor-graduation microfinance integrated-development',
  'education early-childhood youth skills disability-inclusion migration',
  'aarong handmade-paper sericulture',
  'aarong-dairy artificial-insemination',
  'seed-agro nursery',
].map((g) => g.split(' '));
interface OwnQuestion {
  id: string;
  district_id: string | null;
  ask: string;
  answer: string;
  wrong: readonly string[];
  text: string;
  source_title: string;
  source_url: string;
}
export const ownQuestions = (list: readonly OwnQuestion[]): GameFact[] =>
  list.map(({ source_title: title, source_url: url, ...q }) => ({
    ...q,
    also: [],
    source: { title, url },
  }));
const YEAR = /[১২][০-৯]{3}/g;
const ABED = 'ফজলে হাসান আবেদ';
const digits = (n: number) => String(n).replace(/\d/g, (c) => '০১২৩৪৫৬৭৮৯'[Number(c)]!);
const value = (s: string) => Number(s.replace(/[০-৯]/g, (c) => String('০১২৩৪৫৬৭৮৯'.indexOf(c))));

export function bracQuestions(facts: readonly BracFact[]): GameFact[] {
  const usable = facts.filter((f) => f.use.includes('quiz'));
  return usable.flatMap((f): GameFact[] => {
    // "He" means nothing on a card of its own.
    const text = f.bn
      .replace(/(^|\s)তিনি(?=\s)/, `$1${ABED}`)
      .replace(/(^|\s)তাঁকে(?=\s)/, `$1${ABED}কে`)
      .replace(/(^|\s)তাঁর(?=\s)/, `$1${ABED}ের`);
    const base = {
      district_id: null,
      also: [],
      source: { title: f.source_title, url: f.source_url },
    };
    const out: GameFact[] = [];
    const years = text.match(YEAR) ?? [];
    if (years.length === 1 && f.topic !== 'reach' && text.includes(`${years[0]} সাল`)) {
      const right = value(years[0]);
      const wrong = [-21, -16, -11, -7, -4, 4, 7, 11, 16, 21].map((d) => right + d);
      out.push({
        ...base,
        id: `${f.id}.year`,
        text,
        ask: text.replace(years[0], 'কোন').replace(/।\s*$/, '?'),
        answer: years[0],
        wrong: wrong.filter((y) => y > 1925 && y <= 2025).map(digits),
      });
    }
    const w = WRITTEN[f.id];
    if (w) {
      if (!f.bn.includes(w[1])) throw new Error(`"${w[1]}" no longer stands in the fact ${f.id}`);
      out.push({
        ...base,
        id: `${f.id}.ask`,
        text,
        ask: w[0],
        answer: w[1],
        wrong: w[2].split('|'),
      });
    }
    if (
      (f.topic === 'field' || f.topic === 'enterprise') &&
      f.title_bn &&
      !text.includes(f.title_bn)
    )
      out.push({
        ...base,
        id: `${f.id}.work`,
        text: `${f.title_bn}: ${text}`,
        ask: `ব্র্যাকের কোন ${f.topic === 'field' ? 'কর্মসূচির' : 'উদ্যোগের'} কথা? ${text}`,
        answer: f.title_bn,
        wrong: usable
          .filter((g) => g.topic === f.topic && g.id !== f.id && g.title_bn)
          .filter((g) => !ALIKE.some((a) => a.includes(f.id) && a.includes(g.id)))
          .map((g) => g.title_bn!),
      });
    return out;
  });
}

if (process.argv[1]?.endsWith('build-facts.ts')) {
  const list = [
    ...bracQuestions(readJson<BracFact[]>('content/brac-facts.json')),
    ...ownQuestions(readJson<OwnQuestion[]>('content/quiz-questions.json')),
  ];
  const out = new URL('../../src/features/play/facts.json', import.meta.url);
  writeJson(decodeURIComponent(out.pathname.replace(/^\/(?=\w:)/, '')), list);
  console.log(`${list.length} questions about BRAC`);
  if (process.argv.includes('--show'))
    list.forEach((f) => console.log(f.ask, '|', f.answer, '|', f.wrong.slice(0, 3).join(', ')));
}

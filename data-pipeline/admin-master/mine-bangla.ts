// Mines Bangla upazila and district names from the KML's Bangla addresses
// ("থানা: বালিয়াকান্দি, জেলা: রাজবাড়ী"). Each branch votes for the unit its point falls
// in (spatial join). A name is accepted only when the vote is clear and its first letter
// agrees with the English name; everything else is left for BRAC, never guessed.
import { initialsAgree, nfc, squash } from '../lib/text.ts';

export type Label = 'thana' | 'upazila' | 'district';

// A label is a whole word: no Bangla letter before it, and none after it except the
// visarga used as a colon ("থানাঃ"). So "থানার পাশে" (next to the police station) is skipped.
const AFTER = '(?![\\u0980-\\u0982\\u0984-\\u09FF])';
const LABEL_RE: Record<Label, RegExp> = {
  thana: new RegExp(`(?<![\\u0980-\\u09FF])থানা${AFTER}`, 'g'),
  upazila: new RegExp(`(?<![\\u0980-\\u09FF])উপজেলা${AFTER}`, 'g'),
  // Not preceded by a Bangla letter, which also excludes "উপজেলা".
  district: new RegExp(`(?<![\\u0980-\\u09FF])জেলা${AFTER}`, 'g'),
};

/** Words that end a value: the next label of the address. */
const NEXT_LABEL =
  /^(?:থানা|উপজেলা|জেলা|পোস্ট|পোষ্ট|পো|ডাকঘর|ইউনিয়ন|ওয়ার্ড|গ্রাম|ল্যান্ডমার্ক|হোল্ডিং|রোড|বিভাগ|মোবাইল|ফোন)$/;

/** A value starting with one of these is a landmark ("থানা রোড", "উপজেলা পরিষদ"), not a name. */
const NOT_A_NAME =
  /^(?:রোড|মোড়|মোড|পরিষদ|কমপ্লেক্স|গেট|সংলগ্ন|ভবন|সড়ক|সদর|এর|হতে|থেকে|সামনে|পাশে|পিছনে|মসজিদ|কম্পাউন্ড|মাঠ|বাজার|কোয়ার্টার|অফিস|শহর|মডেল)/;

/** Bangla letters and signs that can sit inside a name (no digits, danda or visarga). */
const NAME_WORD = /^[ঀ-ং঄-ৣৰ-৿‌‍]+/;

export interface MinedValue {
  value: string;
  /** True when the value runs to the end of an address that may have been cut. */
  maybeCut: boolean;
}

/**
 * Pulls every value after `label` out of one address: the run of Bangla words after the
 * label and its punctuation (":", "ঃ", "-", ":-"), up to the next delimiter or label.
 */
export function extractLabelled(
  address: string,
  label: Label,
  addressMaybeCut: boolean,
): MinedValue[] {
  const text = nfc(squash(address));
  const out: MinedValue[] = [];
  const re = new RegExp(LABEL_RE[label].source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    let i = m.index + m[0].length;
    // Each combining mark is matched on its own (one code point at a time), by design.
    // eslint-disable-next-line no-misleading-character-class
    while (i < text.length && /[\s:\u0983\-–—=]/.test(text.charAt(i))) i++;
    const rest = text
      .slice(i)
      .split(' ')
      .filter((w) => w !== '');
    const words: string[] = [];
    // True while the value could still run on: no delimiter or label has closed it.
    let open = true;
    for (let k = 0; k < rest.length; k++) {
      const w = rest[k] as string;
      const core = NAME_WORD.exec(w)?.[0] ?? '';
      if (core === '' || NEXT_LABEL.test(core)) {
        open = false;
        break;
      }
      words.push(core);
      // Punctuation right after the word ends the value ("লালমোহন," / "সদর।" / "জেলাঃ").
      if (core.length < w.length || words.length >= 4) {
        open = k === rest.length - 1 && core.length === w.length;
        break;
      }
    }
    // "মিরপুর মডেল" = Mirpur Model Thana: the police designation, not part of the name.
    if (words.length > 1 && words[words.length - 1] === 'মডেল') words.pop();
    if (words.length === 0) continue;
    const value = words.join(' ');
    if (NOT_A_NAME.test(value)) continue;
    out.push({ value, maybeCut: open && addressMaybeCut });
  }
  return out;
}

/**
 * Spelling-variant key for voting: the consonant skeleton. Vowel signs, hasanta,
 * chandrabindu and spaces are dropped; ড়/ঢ় fold to র, ণ to ন, ষ/স to শ, য় to য, ং to ঙ,
 * and doubled letters collapse. "আগৈলঝরা" and "আগৈলঝাড়া" vote together. Votes are only
 * ever compared within one polygon, so two different places rarely share a skeleton; the
 * spelling shown is always one BRAC actually wrote.
 */
export function bnLooseKey(s: string): string {
  return (
    nfc(s)
      // After NFC, ড় and ঢ় are ড/ঢ + nukta (U+09BC): fold them to র, then drop other nukta (য় → য).
      .replace(/[ডঢ]়/g, 'র')
      .replace(/়/g, '')
      // Spaces, ZWNJ/ZWJ, vowel signs + hasanta (U+09BE–U+09CD), chandrabindu, au length mark.
      // eslint-disable-next-line no-misleading-character-class -- strips each mark on its own
      .replace(/[\s\u200C\u200D\u09BE-\u09CD\u0981\u09D7]/g, '')
      .replace(/ণ/g, 'ন') // ণ → ন
      .replace(/[ষস]/g, 'শ') // ষ, স → শ
      .replace(/ং/g, 'ঙ') // ং → ঙ
      .replace(/ঞ/g, 'ন') // ঞ → ন (গঞ্জ = গন্জ)
      .replace(/ঞ/g, 'ন') // ঞ → ন (গঞ্জ / গন্জ)
      .replace(/(.)\1+/gu, '$1')
  );
}

export interface Vote {
  value: string;
  votes: number;
}

export type MineReason =
  | 'no_branches'
  | 'no_label'
  | 'split_vote'
  | 'single_vote_contested'
  | 'initials'
  | 'qualifier'
  | 'spelling_tie'
  | 'duplicate';

export interface MinedName {
  /** Accepted Bangla name, or null = "needs BRAC". */
  bn: string | null;
  /** Why it was not accepted (null when accepted). */
  reason: null | MineReason;
  votes: Vote[];
  /** Usable values seen for the unit. */
  voters: number;
}

/** English parts to test initials against: "Barishal Sadar (Kotwali)" → both names. */
function englishParts(en: string): string[] {
  const parts = [en.replace(/\s*\(.*\)\s*/, '')];
  const inner = /\(([^)]+)\)/.exec(en)?.[1];
  if (inner) parts.push(inner);
  return parts;
}

export interface DecideOptions {
  /**
   * Bangla prefixes BRAC writes before some unit names, tested away before the initials
   * check: the district's name ("কুমিল্লা আদর্শ সদর" for Adarsha Sadar).
   */
  prefixes?: string[];
}

/** English words that must appear in the Bangla too ("Tongi Pashchim" is not "টঙ্গী"). */
const QUALIFIERS: readonly { en: RegExp; bn: string }[] = [
  { en: /\bSadar\b/i, bn: 'সদর' },
  { en: /\b(?:Pashchim|Paschim)\b/i, bn: 'পশ্চিম' },
  { en: /\bPurba\b/i, bn: 'পূর্ব' },
  { en: /\bUttar\b/i, bn: 'উত্তর' },
  { en: /\b(?:Dakshin|Dakkhin)\b/i, bn: 'দক্ষিণ' },
];

/** Name endings that must agree ("Bochaganj" is not "বোঁচা"). */
const SUFFIXES: readonly { en: RegExp; bn: string }[] = [
  { en: /ganj$/i, bn: 'গঞ্জ' },
  { en: /pur$/i, bn: 'পুর' },
  { en: /nagar$/i, bn: 'নগর' },
  { en: /(?<!g)hat$/i, bn: 'হাট' },
  { en: /ghat$/i, bn: 'ঘাট' },
];

/**
 * Picks a name from a unit's votes. Rules (all must hold):
 * - only values whose first letter fits the English name, and whose ending fits an English
 *   "-ganj/-pur/-nagar/-hat", count (after an optional district prefix);
 * - spelling variants vote together; the winning group has at least half the plausible
 *   votes, and either 2+ votes or no rival group;
 * - an English "Sadar", "Pashchim", "Purba", "Uttar" or "Dakkhin" needs the Bangla word
 *   too; the bare name supports that spelling but is never shown;
 * - the winning group needs one most-used spelling (a tie goes to BRAC).
 */
export function decide(
  en: string,
  values: MinedValue[],
  branchCount: number,
  opts: DecideOptions = {},
): MinedName {
  if (branchCount === 0) return { bn: null, reason: 'no_branches', votes: [], voters: 0 };
  const usable = values.filter((v) => !v.maybeCut);
  if (usable.length === 0) return { bn: null, reason: 'no_label', votes: [], voters: 0 };
  const tally = new Map<string, number>();
  for (const v of usable) tally.set(v.value, (tally.get(v.value) ?? 0) + 1);
  const votes: Vote[] = [...tally.entries()]
    .map(([value, n]) => ({ value, votes: n }))
    .sort((a, b) => b.votes - a.votes || a.value.localeCompare(b.value));
  const result = (bn: string | null, reason: MinedName['reason']): MinedName => ({
    bn,
    reason,
    votes,
    voters: usable.length,
  });

  const parts = englishParts(en);
  const base = parts[0] ?? en;
  const prefixes = (opts.prefixes ?? []).filter((p) => p !== '');
  const quals = QUALIFIERS.filter((q) => q.en.test(base));
  const suffixes = SUFFIXES.filter((x) => x.en.test(base));
  const hasQuals = (v: string): boolean =>
    quals.every((q) => bnLooseKey(v).includes(bnLooseKey(q.bn)));
  const plausibleValue = (v: string): boolean => {
    if (!suffixes.every((x) => bnLooseKey(v).endsWith(bnLooseKey(x.bn)))) return false;
    const forms = [
      v,
      ...prefixes.filter((p) => v.startsWith(p + ' ')).map((p) => v.slice(p.length + 1)),
    ];
    return forms.some((f) => parts.some((p) => initialsAgree(p, f)));
  };
  const plausible = votes.filter((v) => plausibleValue(v.value));
  if (plausible.length === 0) return result(null, 'initials');

  // Group spelling variants; a bare "X" joins the group of a qualified "X সদর" / "X পশ্চিম".
  const groupKey = (v: string): string => {
    const k = bnLooseKey(v);
    if (quals.length > 0 && !hasQuals(v)) {
      const full = plausible.find((p) => hasQuals(p.value) && bnLooseKey(p.value).includes(k));
      if (full) return bnLooseKey(full.value);
    }
    return k;
  };
  const groups = new Map<string, Vote[]>();
  for (const v of plausible)
    groups.set(groupKey(v.value), [...(groups.get(groupKey(v.value)) ?? []), v]);
  const ranked = [...groups.values()]
    .map((members) => ({ members, votes: members.reduce((s, m) => s + m.votes, 0) }))
    .sort((a, b) => b.votes - a.votes);
  const total = ranked.reduce((s, g) => s + g.votes, 0);
  const top = ranked[0];
  if (!top) return result(null, 'initials');
  const second = ranked[1];
  if (second && second.votes === top.votes) return result(null, 'split_vote');
  if (top.votes * 2 < total) return result(null, 'split_vote');
  if (top.votes === 1 && ranked.length > 1) return result(null, 'single_vote_contested');

  const spellings = [...top.members]
    .sort((a, b) => b.votes - a.votes)
    .filter((s) => hasQuals(s.value));
  if (spellings.length === 0) return result(null, 'qualifier');
  const [best, next] = spellings;
  if (!best) return result(null, 'initials');
  if (next && next.votes === best.votes) return result(null, 'spelling_tie');
  return result(best.value, null);
}

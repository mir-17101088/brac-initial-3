// Text helpers shared by every step. Bangla is compared after NFC, which also folds the
// precomposed nukta letters (U+09DC ড়, U+09DD ঢ়, U+09DF য়) into base + nukta.

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

export function nfc(s: string): string {
  return s.normalize('NFC');
}

/** Collapses runs of whitespace (incl. NBSP and newlines) to one space and trims. */
export function squash(s: string): string {
  return s.replace(/[\s\u00A0]+/g, ' ').trim();
}

export function bnToLatinDigits(s: string): string {
  return s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

export function latinToBnDigits(s: string): string {
  return s.replace(/[0-9]/g, (d) => BN_DIGITS.charAt(Number(d)));
}

export function hasBangla(s: string): boolean {
  return /[ঀ-৿]/.test(s);
}

/** Code-point length (what the contract's maxLength counts). */
export function cpLength(s: string): number {
  return [...s].length;
}

/** Lower-case ASCII slug: "Cox's Bazar" → "coxs-bazar", "Barishal Sadar (Kotwali)" → "barishal-sadar-kotwali". */
export function slugify(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Loose key for matching English spellings across files ("Chapainababganj" vs "Chapai Nawabganj"). */
export function looseKey(s: string): string {
  return slugify(s).replace(/-/g, '');
}

/**
 * Plausibility check between an English place name and a mined Bangla name: the first
 * letter of each must be a known transliteration pair (ক → k/c/q, ব → b/v …). It catches a
 * neighbour's name voted into the wrong unit; it is not a transliterator.
 */
const BN_INITIAL: Record<string, string> = {
  অ: 'ao',
  আ: 'a',
  ই: 'ie',
  ঈ: 'ie',
  উ: 'uo',
  ঊ: 'uo',
  ঋ: 'r',
  এ: 'ea',
  ঐ: 'oa',
  ও: 'ouw',
  ঔ: 'ao',
  ক: 'kcq',
  খ: 'k',
  গ: 'g',
  ঘ: 'g',
  চ: 'c',
  ছ: 'c',
  জ: 'jz',
  ঝ: 'jz',
  ট: 't',
  ঠ: 't',
  ড: 'dr',
  ঢ: 'dr',
  ত: 't',
  থ: 't',
  দ: 'd',
  ধ: 'd',
  ন: 'n',
  প: 'p',
  ফ: 'fp',
  ব: 'bv',
  ভ: 'bv',
  ম: 'm',
  য: 'jzy',
  র: 'r',
  ল: 'l',
  শ: 's',
  ষ: 's',
  স: 's',
  হ: 'h',
};

export function initialsAgree(en: string, bn: string): boolean {
  const e = slugify(en).charAt(0);
  const b = nfc(bn).charAt(0);
  const allowed = BN_INITIAL[b];
  return allowed !== undefined && e !== '' && allowed.includes(e);
}

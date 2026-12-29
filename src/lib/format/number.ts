import { localizeDigits } from './digits.ts';
import type { Lang } from './types.ts';

const LAKH = 1e5;
const CRORE = 1e7;

/** Indian grouping of an unsigned integer string: "1234567" -> "12,34,567". */
function groupIndian(int: string): string {
  if (int.length <= 3) return int;
  const parts: string[] = [int.slice(-3)];
  let rest = int.slice(0, -3);
  while (rest.length > 2) {
    parts.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest) parts.unshift(rest);
  return parts.join(',');
}

/** toFixed throws outside 0..100; 20 is more than a double carries. */
function fractionDigits(max: number | undefined, fallback: number): number {
  const v = max === undefined || !Number.isFinite(max) ? fallback : Math.floor(max);
  return Math.min(20, Math.max(0, v));
}

export interface NumberOptions {
  /** Most fraction digits kept; trailing zeros are trimmed. Clamped to 0..20. */
  maxFraction?: number;
}

/**
 * 1129 -> "১,১২৯" (bn) / "1,129" (en), Indian grouping in both. Default maxFraction 2,
 * rounding half away from zero. Non-finite renders "". Own code, not Intl (ARCHITECTURE §7).
 */
export function formatNumber(n: number, lang: Lang, opts: NumberOptions = {}): string {
  if (!Number.isFinite(n)) return '';
  const abs = Math.abs(n);
  // toFixed switches to exponent notation at 1e21; BigInt keeps every digit.
  const fixed =
    abs >= 1e21 ? BigInt(abs).toString() : abs.toFixed(fractionDigits(opts.maxFraction, 2));
  const [int = '0', rawFrac = ''] = fixed.split('.');
  const frac = rawFrac.replace(/0+$/, '');
  const out = groupIndian(int) + (frac ? '.' + frac : '');
  return localizeDigits(n < 0 && out !== '0' ? '-' + out : out, lang);
}

/**
 * 350000 -> "৩.৫ লাখ" / "3.5 lakh"; 12000000 -> "১.২ কোটি" / "1.2 crore".
 * Below a lakh (after rounding): full grouping. Default maxFraction 1.
 */
export function formatCompact(n: number, lang: Lang, opts: NumberOptions = {}): string {
  if (!Number.isFinite(n)) return '';
  const max = fractionDigits(opts.maxFraction, 1);
  const round = (v: number) => Number(v.toFixed(max));
  const abs = Math.abs(n);
  if (round(abs) < LAKH) return formatNumber(n, lang, { maxFraction: max });
  let crore = abs >= CRORE;
  let v = round(abs / (crore ? CRORE : LAKH));
  if (!crore && v >= 100) {
    // 99,99,999 rounds to "100 lakh": say "1 crore" instead.
    crore = true;
    v = round(abs / CRORE);
  }
  const word = lang === 'bn' ? (crore ? 'কোটি' : 'লাখ') : crore ? 'crore' : 'lakh';
  return `${formatNumber(n < 0 ? -v : v, lang, { maxFraction: max })} ${word}`;
}

/**
 * The "[n]টি" counter (DESIGN-SPEC §7.2): 35 -> "৩৫টি" (bn) / "35" (en), so
 * "৩৫টি শাখা", never "৩৫ শাখা". A count is a whole number: decimals round.
 */
export function formatCount(n: number, lang: Lang): string {
  const num = formatNumber(n, lang, { maxFraction: 0 });
  return num && lang === 'bn' ? num + 'টি' : num;
}

/** The English two-form plural (ARCHITECTURE §7): (1, 'branch', 'branches') -> 'branch'. */
export function pluralEn(n: number, one: string, other: string): string {
  return Math.abs(n) === 1 ? one : other;
}

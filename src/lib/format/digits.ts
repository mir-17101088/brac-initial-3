import type { Lang } from './types.ts';

const BN = '০১২৩৪৫৬৭৮৯';

/** "463" -> "৪৬৩". Only ASCII digits change. */
export function toBnDigits(s: string): string {
  return s.replace(/[0-9]/g, (d) => BN.charAt(Number(d)));
}

/** "৪৬৩" -> "463". Only Bangla digits change. */
export function toLatinDigits(s: string): string {
  return s.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
}

export function localizeDigits(s: string, lang: Lang): string {
  return lang === 'bn' ? toBnDigits(s) : s;
}

/** For search and code inputs: NFC, then Bangla digits as Latin (৪৬৩ = 463). */
export function normalizeInput(s: string): string {
  return toLatinDigits(s.normalize('NFC'));
}

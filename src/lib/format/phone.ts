import { localizeDigits } from './digits.ts';
import type { Lang } from './types.ts';

export interface Phone {
  /** National form as printed in the CSV: "০২০০০০০০০০৩". */
  display: string;
  /** "tel:+8802000000003". */
  href: string;
}

const E164 = /^\+[1-9]\d{6,14}$/;

/**
 * Display text and tel: href from ONE stored E.164 value, so they can never diverge
 * (UX-01 / AR-05). Bangladesh (+880) numbers display in national form with the trunk 0.
 * Returns null for anything that is not E.164.
 */
export function formatPhone(e164: string, lang: Lang): Phone | null {
  const v = e164.trim();
  if (!E164.test(v)) return null;
  const national = v.startsWith('+880') ? '0' + v.slice(4) : v;
  return { display: localizeDigits(national, lang), href: 'tel:' + v };
}

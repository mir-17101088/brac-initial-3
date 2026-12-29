import { localizeDigits } from './digits.ts';
import type { Lang } from './types.ts';

/** DESIGN-SPEC §7.2, verbatim (NFC). */
const MONTHS: Record<Lang, readonly string[]> = {
  bn: [
    'জানুয়ারি',
    'ফেব্রুয়ারি',
    'মার্চ',
    'এপ্রিল',
    'মে',
    'জুন',
    'জুলাই',
    'আগস্ট',
    'সেপ্টেম্বর',
    'অক্টোবর',
    'নভেম্বর',
    'ডিসেম্বর',
  ],
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
};

/**
 * Calendar days are counted in Bangladesh time (UTC+6, no DST since 2009), not the
 * device zone: the content and its readers are in Bangladesh, and old phones often
 * carry a wrong zone. Date-only strings ("2026-10-20") are calendar dates as given.
 */
const BD_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type DateInput = string | number | Date;

interface Ymd {
  y: number;
  m: number; // 1..12
  d: number;
}

function fromUtc(t: number): Ymd | null {
  if (!Number.isFinite(t)) return null;
  const u = new Date(t);
  if (Number.isNaN(u.getTime())) return null;
  return { y: u.getUTCFullYear(), m: u.getUTCMonth() + 1, d: u.getUTCDate() };
}

function toYmd(input: DateInput): Ymd | null {
  if (typeof input === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
    if (m) {
      const ymd = { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
      const back = fromUtc(Date.UTC(ymd.y, ymd.m - 1, ymd.d));
      // Rejects "2026-02-30" instead of rolling it over to 2 March.
      return back && back.y === ymd.y && back.m === ymd.m && back.d === ymd.d ? ymd : null;
    }
  }
  const t = typeof input === 'string' ? Date.parse(input) : Number(input);
  return fromUtc(t + BD_OFFSET_MS);
}

function dayNumber(v: Ymd): number {
  return Date.UTC(v.y, v.m - 1, v.d) / DAY_MS;
}

/** 10 -> "অক্টোবর" / "October". Anything but a whole 1..12 renders "". */
export function formatMonth(month: number, lang: Lang): string {
  return MONTHS[lang][month - 1] ?? '';
}

/** (7, 10) -> "জুলাই–অক্টোবর" (en dash, no spaces); one month when they match. */
export function formatMonthRange(from: number, to: number, lang: Lang): string {
  const a = formatMonth(from, lang);
  const b = formatMonth(to, lang);
  if (!a || !b) return '';
  return from === to ? a : `${a}–${b}`;
}

/** Metric `as_of` "2026-10" -> "অক্টোবর ২০২৬" / "October 2026". Invalid renders "". */
export function formatMonthYear(yearMonth: string, lang: Lang): string {
  const m = /^(\d{4})-(\d{2})$/.exec(yearMonth.trim());
  const name = m ? formatMonth(Number(m[2]), lang) : '';
  return m && name ? `${name} ${localizeDigits(m[1] ?? '', lang)}` : '';
}

/** "2026-10-20" -> "২০ অক্টোবর ২০২৬" / "20 October 2026" (day month year). Invalid renders "". */
export function formatDate(input: DateInput, lang: Lang): string {
  const v = toYmd(input);
  if (!v) return '';
  return localizeDigits(`${v.d} ${formatMonth(v.m, lang)} ${v.y}`, lang);
}

/**
 * Within 7 days: "আজ", "গতকাল", "৩ দিন আগে" (en "today", "yesterday", "3 days ago").
 * Older, or in the future (clock skew), falls back to formatDate.
 */
export function formatRelativeDate(
  input: DateInput,
  lang: Lang,
  now: DateInput = Date.now(),
): string {
  const v = toYmd(input);
  const today = toYmd(now);
  if (!v || !today) return '';
  const days = dayNumber(today) - dayNumber(v);
  if (days === 0) return lang === 'bn' ? 'আজ' : 'today';
  if (days === 1) return lang === 'bn' ? 'গতকাল' : 'yesterday';
  if (days > 1 && days < 7)
    return lang === 'bn' ? `${localizeDigits(String(days), 'bn')} দিন আগে` : `${days} days ago`;
  return formatDate(input, lang);
}

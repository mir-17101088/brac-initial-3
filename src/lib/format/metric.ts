import { formatCompact, formatCount, formatNumber } from './number.ts';
import type { Lang, Metric } from './types.ts';

export interface MetricOptions {
  /** "display" (tiles, labels): approx -> "~১২". "text" (running text): bn approx -> "প্রায় ১২". */
  style?: 'display' | 'text';
  /** Lakh/crore compact form. */
  compact?: boolean;
  /** Bangla classifier "টি" ("প্রায় ৪৫টি"); the number rounds to whole. Not added to "plus" ("৫৫০+") or compact forms. */
  classifier?: boolean;
  maxFraction?: number;
}

/**
 * exact "১,১২৯" · approx "~১,১২৯" or, in running text, "প্রায় ১,১২৯" · plus "৫৫০+"
 * (DESIGN-SPEC §7.2). "~" sits on the number with no space; English approx is always "~".
 */
export function formatMetric(
  m: Pick<Metric, 'value' | 'qualifier'>,
  lang: Lang,
  opts: MetricOptions = {},
): string {
  const n = opts.maxFraction === undefined ? {} : { maxFraction: opts.maxFraction };
  const counted = opts.classifier && !opts.compact && m.qualifier !== 'plus';
  const num = counted
    ? formatCount(m.value, lang)
    : opts.compact
      ? formatCompact(m.value, lang, n)
      : formatNumber(m.value, lang, n);
  if (num === '') return '';
  if (m.qualifier === 'plus') return num + '+';
  if (m.qualifier === 'exact') return num;
  return opts.style === 'text' && lang === 'bn' ? `প্রায় ${num}` : `~${num}`;
}

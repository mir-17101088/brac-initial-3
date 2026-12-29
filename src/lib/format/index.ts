export { bn, count } from './bn.ts';
export type { Lang, Metric, MetricQualifier } from './types.ts';
export { localizeDigits, normalizeInput, toBnDigits, toLatinDigits } from './digits.ts';
export {
  formatCompact,
  formatCount,
  formatNumber,
  pluralEn,
  type NumberOptions,
} from './number.ts';
export { formatMetric, type MetricOptions } from './metric.ts';
export {
  formatDate,
  formatMonth,
  formatMonthRange,
  formatMonthYear,
  formatRelativeDate,
  type DateInput,
} from './date.ts';
export { formatPhone, type Phone } from './phone.ts';

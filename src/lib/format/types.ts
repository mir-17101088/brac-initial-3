/** UI language. Numbers follow the UI language, never the content language (ARCHITECTURE §7). */
export type Lang = 'bn' | 'en';

/** 04-app-readiness §2D. Only `value` and `qualifier` matter for rendering. */
export type MetricQualifier = 'exact' | 'approx' | 'plus';
export interface Metric {
  value: number;
  qualifier: MetricQualifier;
  as_of: string;
  source: string;
}

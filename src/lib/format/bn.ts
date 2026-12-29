// Short names for what every Bangla page needs.
import { formatCount, formatNumber } from './number.ts';

/** 4057 -> "৪,০৫৭". */
export const bn = (n: number, maxFraction = 0): string => formatNumber(n, 'bn', { maxFraction });
/** 38 -> "৩৮টি". */
export const count = (n: number): string => formatCount(n, 'bn');

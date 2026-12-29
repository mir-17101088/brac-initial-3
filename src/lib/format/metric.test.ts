import { expect, test } from 'vitest';
import { formatMetric } from './metric.ts';

test('exact, approx and plus (DESIGN-SPEC §7.2)', () => {
  expect(formatMetric({ value: 1129, qualifier: 'exact' }, 'bn')).toBe('১,১২৯');
  expect(formatMetric({ value: 1129, qualifier: 'approx' }, 'bn')).toBe('~১,১২৯');
  expect(formatMetric({ value: 1129, qualifier: 'approx' }, 'en')).toBe('~1,129');
  expect(formatMetric({ value: 12, qualifier: 'approx' }, 'bn', { style: 'text' })).toBe(
    'প্রায় ১২',
  );
  expect(formatMetric({ value: 12, qualifier: 'approx' }, 'en', { style: 'text' })).toBe('~12');
  expect(formatMetric({ value: 550, qualifier: 'plus' }, 'bn')).toBe('৫৫০+');
  expect(formatMetric({ value: 550, qualifier: 'plus' }, 'en')).toBe('550+');
  expect(formatMetric({ value: 550, qualifier: 'plus' }, 'bn', { style: 'text' })).toBe('৫৫০+');
});

test('classifier and compact', () => {
  expect(
    formatMetric({ value: 45, qualifier: 'approx' }, 'bn', { style: 'text', classifier: true }),
  ).toBe('প্রায় ৪৫টি');
  expect(formatMetric({ value: 35, qualifier: 'exact' }, 'bn', { classifier: true })).toBe('৩৫টি');
  expect(formatMetric({ value: 35, qualifier: 'exact' }, 'en', { classifier: true })).toBe('35');
  expect(formatMetric({ value: 550, qualifier: 'plus' }, 'bn', { classifier: true })).toBe('৫৫০+');
  expect(formatMetric({ value: 350000, qualifier: 'approx' }, 'bn', { compact: true })).toBe(
    '~৩.৫ লাখ',
  );
  expect(
    formatMetric({ value: 350000, qualifier: 'approx' }, 'bn', { compact: true, classifier: true }),
  ).toBe('~৩.৫ লাখ');
  expect(formatMetric({ value: 25000000, qualifier: 'plus' }, 'en', { compact: true })).toBe(
    '2.5 crore+',
  );
});

test('zero, negatives, decimals, very large and non-finite', () => {
  expect(formatMetric({ value: 0, qualifier: 'exact' }, 'bn')).toBe('০');
  expect(formatMetric({ value: 0, qualifier: 'approx' }, 'bn', { classifier: true })).toBe('~০টি');
  expect(formatMetric({ value: -3.5, qualifier: 'exact' }, 'bn')).toBe('-৩.৫');
  expect(formatMetric({ value: -12, qualifier: 'approx' }, 'en')).toBe('~-12');
  expect(formatMetric({ value: 3.5, qualifier: 'approx' }, 'en', { maxFraction: 0 })).toBe('~4');
  expect(formatMetric({ value: 1129.456, qualifier: 'approx' }, 'bn')).toBe('~১,১২৯.৪৬');
  expect(formatMetric({ value: 4.6, qualifier: 'exact' }, 'bn', { classifier: true })).toBe('৫টি');
  expect(formatMetric({ value: 1e21, qualifier: 'plus' }, 'en')).toBe(
    '1,00,00,00,00,00,00,00,00,00,000+',
  );
  expect(formatMetric({ value: 1e21, qualifier: 'approx' }, 'bn', { compact: true })).toBe(
    '~১০,০০,০০,০০,০০,০০,০০০ কোটি',
  );
  expect(formatMetric({ value: NaN, qualifier: 'approx' }, 'bn')).toBe('');
  expect(formatMetric({ value: Infinity, qualifier: 'plus' }, 'en', { compact: true })).toBe('');
});

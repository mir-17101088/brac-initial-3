import { describe, expect, test } from 'vitest';
import { formatCompact, formatCount, formatNumber, pluralEn } from './number.ts';

describe('formatNumber', () => {
  test.each([
    [0, '০', '0'],
    [-0, '০', '0'],
    [7, '৭', '7'],
    [999, '৯৯৯', '999'],
    [1129, '১,১২৯', '1,129'],
    [100000, '১,০০,০০০', '1,00,000'],
    [1234567, '১২,৩৪,৫৬৭', '12,34,567'],
    [-7, '-৭', '-7'],
    [-1234567, '-১২,৩৪,৫৬৭', '-12,34,567'],
    [1129.5, '১,১২৯.৫', '1,129.5'],
    [-1129.5, '-১,১২৯.৫', '-1,129.5'],
    [0.5, '০.৫', '0.5'],
    [3.14159, '৩.১৪', '3.14'],
    [2.0, '২', '2'],
    [-0.001, '০', '0'],
    [Number.MAX_SAFE_INTEGER, '৯,০০,৭১,৯৯,২৫,৪৭,৪০,৯৯১', '9,00,71,99,25,47,40,991'],
    [1e21, '১,০০,০০,০০,০০,০০,০০,০০,০০,০০,০০০', '1,00,00,00,00,00,00,00,00,00,000'],
    [-1e21, '-১,০০,০০,০০,০০,০০,০০,০০,০০,০০,০০০', '-1,00,00,00,00,00,00,00,00,00,000'],
  ])('%s -> %s / %s', (n, bn, en) => {
    expect(formatNumber(n, 'bn')).toBe(bn);
    expect(formatNumber(n, 'en')).toBe(en);
  });

  test('maxFraction rounds half away from zero and is clamped to 0..20', () => {
    expect(formatNumber(1.23456, 'en', { maxFraction: 0 })).toBe('1');
    expect(formatNumber(1.23456, 'en', { maxFraction: 4 })).toBe('1.2346');
    expect(formatNumber(2.5, 'en', { maxFraction: 0 })).toBe('3');
    expect(formatNumber(-2.5, 'en', { maxFraction: 0 })).toBe('-3');
    expect(formatNumber(-0.001, 'bn', { maxFraction: 3 })).toBe('-০.০০১');
    expect(formatNumber(1.5, 'en', { maxFraction: -1 })).toBe('2');
    expect(formatNumber(0.1, 'en', { maxFraction: 500 })).toBe('0.10000000000000000555');
    expect(formatNumber(1.25, 'en', { maxFraction: NaN })).toBe('1.25');
  });

  test('non-finite renders empty', () => {
    expect(formatNumber(NaN, 'bn')).toBe('');
    expect(formatNumber(Infinity, 'en')).toBe('');
    expect(formatNumber(-Infinity, 'bn')).toBe('');
  });
});

describe('formatCompact', () => {
  test.each([
    [0, '০', '0'],
    [999.94, '৯৯৯.৯', '999.9'],
    [99999, '৯৯,৯৯৯', '99,999'],
    [99999.96, '১ লাখ', '1 lakh'],
    [100000, '১ লাখ', '1 lakh'],
    [350000, '৩.৫ লাখ', '3.5 lakh'],
    [-350000, '-৩.৫ লাখ', '-3.5 lakh'],
    [-99999, '-৯৯,৯৯৯', '-99,999'],
    [9999999, '১ কোটি', '1 crore'],
    [12000000, '১.২ কোটি', '1.2 crore'],
    [123456789, '১২.৩ কোটি', '12.3 crore'],
    [5e15, '৫০,০০,০০,০০০ কোটি', '50,00,00,000 crore'],
  ])('%s -> %s / %s', (n, bn, en) => {
    expect(formatCompact(n, 'bn')).toBe(bn);
    expect(formatCompact(n, 'en')).toBe(en);
  });

  test('maxFraction', () => {
    expect(formatCompact(356789, 'bn', { maxFraction: 2 })).toBe('৩.৫৭ লাখ');
    expect(formatCompact(356789, 'en', { maxFraction: 0 })).toBe('4 lakh');
  });

  test('non-finite renders empty', () => {
    expect(formatCompact(NaN, 'bn')).toBe('');
    expect(formatCompact(Infinity, 'en')).toBe('');
  });
});

describe('formatCount ("[n]টি", DESIGN-SPEC §7.2)', () => {
  test.each([
    [0, '০টি', '0'],
    [35, '৩৫টি', '35'],
    [871, '৮৭১টি', '871'],
    [-3, '-৩টি', '-3'],
    [2.5, '৩টি', '3'],
    [123456789, '১২,৩৪,৫৬,৭৮৯টি', '12,34,56,789'],
  ])('%s -> %s / %s', (n, bn, en) => {
    expect(formatCount(n, 'bn')).toBe(bn);
    expect(formatCount(n, 'en')).toBe(en);
  });

  test('pattern "৩৫টি শাখা"; non-finite renders empty', () => {
    expect(`${formatCount(35, 'bn')} শাখা`).toBe('৩৫টি শাখা');
    expect(formatCount(NaN, 'bn')).toBe('');
  });
});

describe('pluralEn', () => {
  test.each([
    [0, 'branches'],
    [1, 'branch'],
    [-1, 'branch'],
    [1.5, 'branches'],
    [2, 'branches'],
    [1e9, 'branches'],
  ])('%s -> %s', (n, word) => {
    expect(pluralEn(n, 'branch', 'branches')).toBe(word);
  });
});

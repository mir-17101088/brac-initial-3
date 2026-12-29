import { expect, test } from 'vitest';
import { localizeDigits, normalizeInput, toBnDigits, toLatinDigits } from './digits.ts';

test('toBnDigits / toLatinDigits round-trip all ten digits', () => {
  expect(toBnDigits('0123456789')).toBe('০১২৩৪৫৬৭৮৯');
  expect(toLatinDigits('০১২৩৪৫৬৭৮৯')).toBe('0123456789');
});

test('zero, negatives, decimals, large and mixed text', () => {
  expect(toBnDigits('0')).toBe('০');
  expect(toBnDigits('-12')).toBe('-১২');
  expect(toBnDigits('3.5')).toBe('৩.৫');
  expect(toBnDigits('9007199254740991')).toBe('৯০০৭১৯৯২৫৪৭৪০৯৯১');
  expect(toBnDigits('BCUP-12, -3.5')).toBe('BCUP-১২, -৩.৫');
  expect(toLatinDigits('-৩.৫ লাখ')).toBe('-3.5 লাখ');
  expect(toBnDigits('')).toBe('');
});

test('localizeDigits follows the UI language', () => {
  expect(localizeDigits('2026', 'bn')).toBe('২০২৬');
  expect(localizeDigits('2026', 'en')).toBe('2026');
  expect(localizeDigits('-0.5', 'bn')).toBe('-০.৫');
});

test('normalizeInput: Bangla digits as Latin, NFC', () => {
  expect(normalizeInput('৪৬৩')).toBe('463');
  expect(normalizeInput('-৩.৫')).toBe('-3.5');
  // U+09DF (precomposed Yya) is a composition exclusion, so NFC decomposes it to Ya +
  // nukta: both ways of typing "য়" end up equal.
  expect(normalizeInput('য়')).toBe('য়');
  expect(normalizeInput('য়')).toBe('য়');
});

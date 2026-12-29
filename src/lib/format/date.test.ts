import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  formatDate,
  formatMonth,
  formatMonthRange,
  formatMonthYear,
  formatRelativeDate,
} from './date.ts';

const HOUR = 60 * 60 * 1000;

describe('formatMonth', () => {
  test('the twelve glossary names, verbatim and NFC (DESIGN-SPEC §7.2)', () => {
    const bn = Array.from({ length: 12 }, (_, i) => formatMonth(i + 1, 'bn'));
    expect(bn.join(' ')).toBe(
      'জানুয়ারি ফেব্রুয়ারি মার্চ এপ্রিল মে জুন জুলাই আগস্ট সেপ্টেম্বর অক্টোবর নভেম্বর ডিসেম্বর',
    );
    for (const name of bn) expect(name).toBe(name.normalize('NFC'));
    expect(formatMonth(1, 'en')).toBe('January');
    expect(formatMonth(12, 'en')).toBe('December');
  });

  test.each([0, 13, -1, 1.5, NaN, 1e21])('%s renders empty', (m) => {
    expect(formatMonth(m, 'bn')).toBe('');
  });
});

describe('formatMonthRange', () => {
  test('en dash, no spaces; one month when equal; wraps the year', () => {
    expect(formatMonthRange(7, 10, 'bn')).toBe('জুলাই–অক্টোবর');
    expect(formatMonthRange(7, 10, 'en')).toBe('July–October');
    expect(formatMonthRange(10, 10, 'bn')).toBe('অক্টোবর');
    expect(formatMonthRange(11, 2, 'bn')).toBe('নভেম্বর–ফেব্রুয়ারি');
  });

  test('an invalid end renders empty', () => {
    expect(formatMonthRange(0, 10, 'bn')).toBe('');
    expect(formatMonthRange(7, -3, 'en')).toBe('');
  });
});

describe('formatMonthYear (Metric as_of)', () => {
  test.each([
    ['2026-10', 'অক্টোবর ২০২৬', 'October 2026'],
    ['2000-01', 'জানুয়ারি ২০০০', 'January 2000'],
    ['9999-12', 'ডিসেম্বর ৯৯৯৯', 'December 9999'],
  ])('%s -> %s / %s', (ym, bn, en) => {
    expect(formatMonthYear(ym, 'bn')).toBe(bn);
    expect(formatMonthYear(ym, 'en')).toBe(en);
  });

  test.each(['', '2026-00', '2026-13', '2026-1', '-2026-10', '2026-10-20', '২০২৬-১০'])(
    '%j renders empty',
    (bad) => {
      expect(formatMonthYear(bad, 'bn')).toBe('');
    },
  );
});

describe('formatDate', () => {
  test.each([
    ['2026-10-20', '২০ অক্টোবর ২০২৬', '20 October 2026'],
    ['2024-02-29', '২৯ ফেব্রুয়ারি ২০২৪', '29 February 2024'],
    ['9999-12-31', '৩১ ডিসেম্বর ৯৯৯৯', '31 December 9999'],
  ])('date-only %s is the calendar date as given', (iso, bn, en) => {
    expect(formatDate(iso, 'bn')).toBe(bn);
    expect(formatDate(iso, 'en')).toBe(en);
  });

  test('timestamps fall on the Bangladesh (UTC+6) calendar day', () => {
    expect(formatDate('2026-10-20T17:59:59Z', 'bn')).toBe('২০ অক্টোবর ২০২৬');
    expect(formatDate('2026-10-20T18:00:00Z', 'bn')).toBe('২১ অক্টোবর ২০২৬');
    expect(formatDate('2026-10-20T00:30:00+06:00', 'en')).toBe('20 October 2026');
    expect(formatDate(new Date(Date.UTC(2026, 9, 20, 12)), 'bn')).toBe('২০ অক্টোবর ২০২৬');
  });

  test('epoch 0, negative, fractional and very large time values', () => {
    expect(formatDate(0, 'bn')).toBe('১ জানুয়ারি ১৯৭০');
    expect(formatDate(-24 * HOUR, 'bn')).toBe('৩১ ডিসেম্বর ১৯৬৯');
    expect(formatDate(-7 * HOUR, 'en')).toBe('31 December 1969');
    expect(formatDate(0.5, 'en')).toBe('1 January 1970');
    expect(formatDate(8.64e15 - 6 * HOUR, 'bn')).toBe('১৩ সেপ্টেম্বর ২৭৫৭৬০');
  });

  test.each([
    '',
    'garbage',
    '2026-02-30',
    '2026-13-01',
    '2026-00-10',
    NaN,
    Infinity,
    8.64e15,
    new Date(NaN),
  ])('%j renders empty', (bad) => {
    expect(formatDate(bad, 'bn')).toBe('');
  });
});

describe('formatRelativeDate', () => {
  const now = '2026-10-21T10:00:00+06:00';

  afterEach(() => {
    vi.useRealTimers();
  });

  test.each([
    ['2026-10-21T00:05:00+06:00', 'আজ', 'today'],
    ['2026-10-21', 'আজ', 'today'],
    ['2026-10-20T23:59:00+06:00', 'গতকাল', 'yesterday'],
    ['2026-10-19', '২ দিন আগে', '2 days ago'],
    ['2026-10-18', '৩ দিন আগে', '3 days ago'],
    ['2026-10-15', '৬ দিন আগে', '6 days ago'],
    ['2026-10-14', '১৪ অক্টোবর ২০২৬', '14 October 2026'],
    ['2025-10-21', '২১ অক্টোবর ২০২৫', '21 October 2025'],
    ['2026-10-22', '২২ অক্টোবর ২০২৬', '22 October 2026'],
  ])('%s -> %s / %s', (iso, bn, en) => {
    expect(formatRelativeDate(iso, 'bn', now)).toBe(bn);
    expect(formatRelativeDate(iso, 'en', now)).toBe(en);
  });

  test('days are counted in Bangladesh time, not UTC', () => {
    // 00:30 on 21 October in Dhaka is still 20 October in UTC.
    expect(formatRelativeDate('2026-10-20T18:30:00Z', 'bn', '2026-10-21T04:00:00Z')).toBe('আজ');
  });

  test('number and Date inputs; defaults to the current time', () => {
    const t = Date.parse(now);
    expect(formatRelativeDate(t - 72 * HOUR, 'bn', t)).toBe('৩ দিন আগে');
    expect(formatRelativeDate(new Date(t), 'en', new Date(t))).toBe('today');
    vi.useFakeTimers();
    vi.setSystemTime(t);
    expect(formatRelativeDate('2026-10-20', 'bn')).toBe('গতকাল');
  });

  test('an invalid date or now renders empty', () => {
    expect(formatRelativeDate('nope', 'bn', now)).toBe('');
    expect(formatRelativeDate('2026-10-20', 'bn', NaN)).toBe('');
  });
});

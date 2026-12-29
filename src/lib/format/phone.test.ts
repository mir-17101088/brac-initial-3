import { describe, expect, test } from 'vitest';
import { toLatinDigits } from './digits.ts';
import { formatPhone } from './phone.ts';

/** The number a caller sees, as international digits: national "0…" form -> "880…". */
function shownDigits(display: string): string {
  const d = toLatinDigits(display).replace(/\D/g, '');
  return display.charAt(0) === '+' ? d : '880' + d.slice(1);
}

describe('formatPhone', () => {
  test('hospital number: Bangla display and tel: href from one value', () => {
    expect(formatPhone('+8802000000003', 'bn')).toEqual({
      display: '০২০০০০০০০০৩',
      href: 'tel:+8802000000003',
    });
    expect(formatPhone('+8802000000003', 'en')).toEqual({
      display: '02000000003',
      href: 'tel:+8802000000003',
    });
  });

  test('the glossary contacts (DESIGN-SPEC §7.2)', () => {
    expect(formatPhone('+8801000000001', 'bn')?.display).toBe('০১০০০০০০০০১');
    expect(formatPhone('+8801000000002', 'bn')?.display).toBe('০১০০০০০০০০২');
  });

  test.each([
    '+8802000000003',
    '+8801000000001',
    '+8801000000002',
    '+88096123456',
    '+442071234567',
    '+999999999999999',
  ])('display digits and href digits never diverge (UX-01, AR-05): %s', (e164) => {
    for (const lang of ['bn', 'en'] as const) {
      const p = formatPhone(e164, lang);
      if (!p) throw new Error('expected a phone');
      expect(p.href).toMatch(/^tel:\+\d+$/);
      expect(shownDigits(p.display)).toBe(p.href.slice('tel:+'.length));
    }
  });

  test('the 12-digit hospital href that shipped on the boards cannot come out', () => {
    const p = formatPhone('+8802000000003', 'bn');
    expect(p?.href).not.toContain('020000000032');
    expect(toLatinDigits(p?.display ?? '')).toBe('02000000003');
  });

  test('non-BD numbers keep the international form; whitespace around is trimmed', () => {
    expect(formatPhone('+442071234567', 'bn')?.display).toBe('+৪৪২০৭১২৩৪৫৬৭');
    expect(formatPhone(' +8802000000003\n', 'bn')?.href).toBe('tel:+8802000000003');
  });

  test.each([
    '',
    '0',
    '-8802000000003',
    '+8802000000003.5',
    '02000000003',
    '+0123456789',
    '+88 02000000003',
    '+880-2000000003',
    '+৮৮০২০০০০০০০০৩',
    '+1234',
    '+1234567890123456',
    'tel:+8802000000003',
  ])('rejects non-E.164 input %j', (bad) => {
    expect(formatPhone(bad, 'bn')).toBeNull();
  });
});

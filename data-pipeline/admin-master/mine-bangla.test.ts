// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { bnLooseKey, decide, extractLabelled } from './mine-bangla.ts';

// Address strings are real KML values (BRAC Microfinance Branch Map).
describe('extractLabelled', () => {
  it('reads থানা and জেলা with the label punctuation BRAC uses', () => {
    const a =
      'গ্রাম- লর্ডহার্ডিঞ্জ, পোস্ট অফিস -লর্ডহার্ডিঞ্জ, থানা- লালমোহন, জেলা- ভোলা। লর্ডহার্ডিঞ্জ বাজার';
    expect(extractLabelled(a, 'thana', false)).toEqual([{ value: 'লালমোহন', maybeCut: false }]);
    expect(extractLabelled(a, 'district', false)).toEqual([{ value: 'ভোলা', maybeCut: false }]);
  });

  it('keeps two-word names and stops at a glued label ("জেলাঃ")', () => {
    expect(extractLabelled('থানা: তেজগাঁও জেলাঃ ঢাকা', 'thana', false)[0]?.value).toBe('তেজগাঁও');
    expect(extractLabelled('থানা:রাজবাড়ী সদর,জেলা: রাজবাড়ী', 'thana', false)[0]?.value).toBe(
      'রাজবাড়ী সদর',
    );
  });

  it('skips "থানার" (next to the police station) and landmarks after the label', () => {
    expect(extractLabelled('সদর থানার পাশে অফিস', 'thana', false)).toEqual([]);
    expect(extractLabelled('উপজেলা পরিষদ সংলগ্ন', 'upazila', false)).toEqual([]);
  });

  it('does not read "উপজেলা" as "জেলা"', () => {
    expect(extractLabelled('উপজেলা-ফুলবাড়ী,জেলা-দিনাজপুর।', 'district', false)).toEqual([
      { value: 'দিনাজপুর', maybeCut: false },
    ]);
  });

  it('flags a value that runs into the end of a cut address', () => {
    const cut = 'হোল্ডিং নং :-০৫৫৫-০০, রোড নং:-৭, পোস্ট অফিস :-পিরোজপুর সদর,থানা:- পিরোজপু';
    expect(extractLabelled(cut, 'thana', true)).toEqual([{ value: 'পিরোজপু', maybeCut: true }]);
  });

  it('drops the police "মডেল" suffix', () => {
    expect(extractLabelled('থানা: মিরপুর মডেল, ঢাকা', 'thana', false)[0]?.value).toBe('মিরপুর');
  });
});

describe('bnLooseKey', () => {
  it('folds spelling variants BRAC mixes', () => {
    expect(bnLooseKey('আমতলি')).toBe(bnLooseKey('আমতলী'));
    expect(bnLooseKey('আগৈলঝরা')).toBe(bnLooseKey('আগৈলঝাড়া'));
    expect(bnLooseKey('বোঁচাগন্জ')).toBe(bnLooseKey('বোচাগঞ্জ'));
    expect(bnLooseKey('কোম্পানি গঞ্জ')).toBe(bnLooseKey('কোম্পনীগঞ্জ'));
  });
  it('keeps different consonants apart', () => {
    expect(bnLooseKey('নলছিটি')).not.toBe(bnLooseKey('নলসিটি'));
  });
});

const v = (value: string, n = 1) => Array.from({ length: n }, () => ({ value, maybeCut: false }));

describe('decide', () => {
  it('accepts a clear majority whose initial fits the English name', () => {
    const r = decide('Baliakandi', [...v('বালিয়াকান্দি', 5), ...v('মধুখালি')], 6);
    expect(r).toMatchObject({ bn: 'বালিয়াকান্দি', reason: null });
  });

  it('ignores a neighbour thana that does not fit the English initial', () => {
    expect(decide('Joydebpur', v('গাজীপুর সদর', 5), 5)).toMatchObject({
      bn: null,
      reason: 'initials',
    });
  });

  it('never picks between tied spellings', () => {
    expect(decide('Amtali', [...v('আমতলি', 2), ...v('আমতলী', 2)], 4)).toMatchObject({
      bn: null,
      reason: 'spelling_tie',
    });
  });

  it('needs সদর for a Sadar unit, and counts the bare town name as support', () => {
    const r = decide('Bagerhat Sadar', [...v('বাগেরহাট', 3), ...v('বাগেরহাট সদর', 3)], 6);
    expect(r).toMatchObject({ bn: 'বাগেরহাট সদর', reason: null });
    expect(decide('Pirojpur Sadar', v('পিরোজপুর', 3), 3)).toMatchObject({
      bn: null,
      reason: 'qualifier',
    });
  });

  it('needs the direction word ("Tongi Pashchim" is not "টঙ্গী")', () => {
    const r = decide('Tongi Pashchim', [...v('টঙ্গী', 2), ...v('টংগী'), ...v('টঙ্গী পশ্চিম')], 4);
    expect(r.bn).toBe('টঙ্গী পশ্চিম');
  });

  it('needs the -ganj ending ("Bochaganj" is not "বোঁচা")', () => {
    expect(decide('Bochaganj', [...v('বোঁচা', 2), ...v('বোঁচাগন্জ')], 3).bn).toBe('বোঁচাগন্জ');
  });

  it('allows the district prefix BRAC writes before city units', () => {
    const r = decide('Adarsha Sadar', v('কুমিল্লা আদর্শ সদর', 4), 4, { prefixes: ['কুমিল্লা'] });
    expect(r.bn).toBe('কুমিল্লা আদর্শ সদর');
  });

  it('leaves units with no branch or no usable label to BRAC', () => {
    expect(decide('Dhanmondi', [], 0).reason).toBe('no_branches');
    expect(decide('Pirojpur Sadar', [{ value: 'পিরোজপু', maybeCut: true }], 1).reason).toBe(
      'no_label',
    );
  });

  it('rejects a single vote against a rival', () => {
    expect(
      decide('Mollahat', [...v('মোল্লারহাট'), ...v('মোল্লাহাট'), ...v('মোকসেদপুর')], 3).bn,
    ).toBeNull();
  });
});

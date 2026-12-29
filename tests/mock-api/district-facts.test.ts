// The sentences on the pages of districts without BRAC's text (src/features/district/facts.ts),
// checked for each of the 64 against the demo data. It lives here because features don't import mocks.
import { describe, expect, test } from 'vitest';
import areas from '../../mocks/fixtures/admin-areas.json';
import atlasFile from '../../mocks/fixtures/atlas/atlas.json';
import pointsFile from '../../mocks/fixtures/atlas/service-points.json';
import type { Atlas, AtlasDistrict, Schema } from '../../src/api/index.ts';
import { aboutDistrict, awayOf } from '../../src/features/district/facts.ts';
import { bn, toLatinDigits } from '../../src/lib/format/index.ts';

describe('facts, over the 64 real districts', () => {
  const atlas = atlasFile as unknown as Atlas;
  const points = (pointsFile as unknown as Schema<'ServicePoint'>[]).flatMap((p) =>
    p.x === null || p.y === null
      ? []
      : [{ id: p.id, district: p.district_id, type: p.type, x: p.x, y: p.y }],
  );
  const by = (slug: string) => atlas.districts.find((x) => x.slug === slug)!;
  const about = (x: AtlasDistrict) => {
    const own = areas.upazilas.filter((u) => u.district_id === x.id);
    const whole = own.length === x.upazila_count && own.every((u) => u.name.bn);
    return aboutDistrict(x, atlas, whole ? own.map((u) => u.name.bn!) : [], points);
  };
  const digits = (text: string) => Number(toLatinDigits(/ ([০-৯]+) নম্বরে/.exec(text)?.[1] ?? '0'));

  test.each(atlas.districts.map((x) => [x.slug, x] as const))('%s', (_slug, x) => {
    const { line, facts } = about(x);
    const all = [...(line ? [line] : []), ...facts];
    // Something to open with, nothing twice, nothing half filled in.
    expect(all.length).toBeGreaterThan(0);
    expect(facts.length).toBeLessThan(4);
    expect(new Set(all).size).toBe(all.length);
    all.forEach((f) => {
      expect(f).toMatch(/।$/);
      expect(f).not.toMatch(/undefined|null|NaN| {2}|^ | ,|০ কিমি দূ/);
    });

    // A place by number of offices is right, shared with nobody, and in the top half.
    const peers = atlas.districts.filter((p) => p.division_id === x.division_id);
    const more = (list: readonly AtlasDistrict[]) =>
      list.filter((p) => p.id !== x.id && p.point_total >= x.point_total).length;
    all.forEach((f) => {
      if (f.startsWith('দেশে সবচেয়ে বেশি')) expect(more(atlas.districts)).toBe(0);
      else if (f.includes('সবচেয়ে বেশি')) expect(more(peers)).toBe(0);
      const rank = digits(f);
      if (!rank) return;
      expect(rank).toBe(more(peers) + 1);
      expect(rank).toBeLessThanOrEqual(peers.length / 2);
    });

    // "Only here" and "one of N" agree with the counts.
    atlas.point_types.forEach((t) => {
      const having = (list: readonly AtlasDistrict[]) =>
        list.filter((p) => p.points_by_type[t.id]).length;
      all.forEach((f) => {
        if (!f.includes(t.name)) return;
        if (f.includes('আছে শুধু এই জেলায়')) {
          expect(having(peers)).toBe(1);
          expect(x.points_by_type[t.id]).toBeGreaterThan(0);
        }
        if (f.includes('তার একটি')) expect(f).toContain(` ${bn(having(atlas.districts))} জেলায়`);
        if (f.startsWith('সবচেয়ে কাছের')) expect(x.points_by_type[t.id]).toBeUndefined();
      });
    });
  });

  test('each end of the country is one district', () => {
    const at = (side: string) =>
      atlas.districts
        .filter((x) => about(x).line?.includes(`দেশের সবচেয়ে ${side}`))
        .map((x) => x.slug);
    expect(['উত্তর', 'দক্ষিণ', 'পূর্ব', 'পশ্চিম'].map(at)).toEqual([
      ['panchagarh'],
      ['coxs-bazar'],
      ['bandarban'],
      ['chapainababganj'],
    ]);
  });

  test('equal totals: neither is given a place', () => {
    const twin = { ...by('bogura'), id: 'twin' };
    const tied = { ...atlas, districts: [...atlas.districts, twin] };
    const { line, facts } = aboutDistrict(by('bogura'), tied, [], []);
    expect([line, ...facts].join()).not.toMatch(/সবচেয়ে বেশি|নম্বরে/);
  });

  test('my own district has no distance from itself', () => {
    expect(awayOf(by('dhaka'), by('dhaka'))).toBeUndefined();
    expect(awayOf(by('khulna'), by('dhaka'))).toMatch(/^~[০-৯]+ কিমি দক্ষিণ-পশ্চিমে$/);
  });
});

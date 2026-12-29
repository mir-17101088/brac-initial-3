import { describe, expect, it } from 'vitest';
import { CAPABILITIES, CAPABILITY_SCOPE } from '../api/index.ts';
import { can, districtsFor, NO_GRANTS, parseGrants } from './capabilities.ts';
import { routeAccess } from './guards.ts';

// As GET /me would send them.
const STAFF = ['content.read', 'footprint.manage_own', 'submission.create', 'submission.read_own'];
const RAJBARI_REVIEWER = [...STAFF, 'review.read:82', 'review.decide:82'];
const MODERATOR = [...STAFF, 'review.read:*', 'review.decide:*'];

describe('parseGrants: the capabilities.yaml grammar', () => {
  it('scope none: the bare action only', () => {
    const g = parseGrants(['content.read', 'footprint.manage_own:82', 'submission.create:']);
    expect(can(g, 'content.read')).toBe(true);
    expect(can(g, 'footprint.manage_own')).toBe(false);
    expect(can(g, 'submission.create')).toBe(false);
  });

  it('scope district: a 2-digit id or "*"; no qualifier grants nothing', () => {
    const g = parseGrants([
      'review.read',
      'review.read:',
      'review.read:8',
      'review.read:082',
      'review.read:ab',
      'review.read:82 ',
      'review.decide:82',
      'review.decide:01',
    ]);
    expect(can(g, 'review.read')).toBe(false);
    expect(can(g, 'review.decide', { districtId: '82' })).toBe(true);
    expect(can(g, 'review.decide', { districtId: '01' })).toBe(true);
    expect(can(g, 'review.decide', { districtId: '26' })).toBe(false);
  });

  it('ignores unknown actions, non-strings and look-alikes (forward compatible)', () => {
    const g = parseGrants([
      'content.publish',
      'future.thing:82',
      42,
      null,
      { action: 'content.read' },
      'CONTENT.READ',
      ' content.read',
      '__proto__',
      'constructor',
    ]);
    expect(g.size).toBe(0);
  });

  it('null, undefined and [] are no grants', () => {
    expect(parseGrants(null).size).toBe(0);
    expect(parseGrants(undefined).size).toBe(0);
    expect(parseGrants([]).size).toBe(0);
    expect(NO_GRANTS.size).toBe(0);
  });

  it('duplicates collapse', () => {
    const g = parseGrants(['review.read:82', 'review.read:82', 'review.read:01']);
    expect(districtsFor(g, 'review.read')).toEqual(['01', '82']);
  });

  it('every generated capability has a scope', () => {
    for (const c of CAPABILITIES) expect(['none', 'district']).toContain(CAPABILITY_SCOPE[c]);
  });
});

describe('can', () => {
  const staff = parseGrants(STAFF);
  const reviewer = parseGrants(RAJBARI_REVIEWER);
  const moderator = parseGrants(MODERATOR);

  it('no grants: nothing', () => {
    for (const c of CAPABILITIES) expect(can(NO_GRANTS, c)).toBe(false);
  });

  it('staff: reading and sending; no review', () => {
    expect(can(staff, 'content.read')).toBe(true);
    expect(can(staff, 'submission.create')).toBe(true);
    expect(can(staff, 'review.read')).toBe(false);
    expect(can(staff, 'review.read', { districtId: '82' })).toBe(false);
  });

  it('a reviewer for one district: that one only; "any district" asks for menu entries', () => {
    expect(can(reviewer, 'review.decide', { districtId: '82' })).toBe(true);
    expect(can(reviewer, 'review.decide', { districtId: '26' })).toBe(false);
    expect(can(reviewer, 'review.decide')).toBe(true);
  });

  it('a moderator: every district', () => {
    expect(can(moderator, 'review.decide', { districtId: '82' })).toBe(true);
    expect(can(moderator, 'review.decide', { districtId: '26' })).toBe(true);
  });

  it('a scope argument for an unscoped action is ignored', () => {
    expect(can(staff, 'content.read', { districtId: '26' })).toBe(true);
  });
});

describe('districtsFor', () => {
  it('"*", a sorted list, or []', () => {
    expect(districtsFor(parseGrants(MODERATOR), 'review.read')).toBe('*');
    expect(districtsFor(parseGrants(['review.read:82', 'review.read:*']), 'review.read')).toBe('*');
    expect(
      districtsFor(
        parseGrants(['review.read:82', 'review.read:26', 'review.read:01']),
        'review.read',
      ),
    ).toEqual(['01', '26', '82']);
    expect(districtsFor(parseGrants(STAFF), 'review.read')).toEqual([]);
  });
});

describe('routeAccess', () => {
  const reviewer = parseGrants(RAJBARI_REVIEWER);
  const slugs: Record<string, string> = { rajbari: '82', dhaka: '26' };
  const resolve = (v: string) => slugs[v] ?? null;

  it('routes without a requirement are open', () => {
    expect(routeAccess(undefined, NO_GRANTS)).toBe('ok');
    expect(routeAccess({}, NO_GRANTS)).toBe('ok');
  });

  it('an unscoped requirement', () => {
    expect(routeAccess({ requires: 'content.read' }, reviewer)).toBe('ok');
    expect(routeAccess({ requires: 'review.read' }, parseGrants(STAFF))).toBe('forbidden');
  });

  it('a district-scoped route resolves its param', () => {
    const handle = { requires: 'review.read', scopeParam: 'slug' } as const;
    expect(routeAccess(handle, reviewer, { slug: 'rajbari' }, resolve)).toBe('ok');
    expect(routeAccess(handle, reviewer, { slug: 'dhaka' }, resolve)).toBe('forbidden');
    expect(routeAccess(handle, parseGrants(MODERATOR), { slug: 'dhaka' }, resolve)).toBe('ok');
  });

  it('the default resolver takes the param as the district id', () => {
    const handle = { requires: 'review.read', scopeParam: 'districtId' } as const;
    expect(routeAccess(handle, reviewer, { districtId: '82' })).toBe('ok');
    expect(routeAccess(handle, reviewer, { districtId: '26' })).toBe('forbidden');
  });

  it('an unknown slug or a missing param falls back to "any district" (the 404 handles it)', () => {
    const handle = { requires: 'review.read', scopeParam: 'slug' } as const;
    expect(routeAccess(handle, reviewer, { slug: 'atlantis' }, resolve)).toBe('ok');
    expect(routeAccess(handle, reviewer, {}, resolve)).toBe('ok');
    expect(routeAccess(handle, parseGrants(STAFF), { slug: 'atlantis' }, resolve)).toBe(
      'forbidden',
    );
  });
});

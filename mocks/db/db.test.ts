// The mock db and the injection syntax (pure units; the HTTP behaviour is covered by
// tests/contract/mock-api.test.ts and tests/mock-api/).
import { describe, expect, it } from 'vitest';
import type { Schema } from '../../src/api/types.ts';
import {
  parseDelay,
  parseFailRules,
  parseFailWith,
  pathMatches,
  describeInjectConfig,
  emptyConfig,
  InjectSyntaxError,
  pickDelay,
} from '../core/inject.ts';
import {
  authorizationFor,
  createDb,
  FILES,
  PERSONA_IDS,
  PERSONAS,
  personaFromAuthorization,
} from './index.ts';

describe('createDb', () => {
  it('knows the 64 districts, the same as in admin-areas.json', async () => {
    const db = createDb();
    const areas = await db.doc<Schema<'AdminAreas'>>(FILES.adminAreas);
    expect(db.districtIds()).toHaveLength(64);
    expect(db.districtIds()).toEqual(areas?.districts.map((d) => d.id).sort());
    expect(db.isDistrict('82')).toBe(true);
    expect(db.isDistrict('00')).toBe(false);
  });

  it('loads a file once, keeps changes as state, and reset() goes back', async () => {
    const db = createDb();
    const doc = () => db.doc<Schema<'AdminAreas'>>(FILES.adminAreas);
    const before = (await doc())!.updated_at;
    (await doc())!.updated_at = 'changed';
    expect((await doc())!.updated_at).toBe('changed');
    db.reset();
    expect((await doc())!.updated_at).toBe(before);
    expect(await db.doc('no/such.json')).toBeNull();
  });

  it('keeps preferences per persona and collections until reset', () => {
    const db = createDb();
    expect(db.updatePrefs('staff', { theme: 'dark' })).toEqual({
      ...PERSONAS.staff.prefs,
      theme: 'dark',
    });
    expect(db.prefs('moderator')).toEqual(PERSONAS.moderator.prefs);
    const list = db.collection('submissions', () => [1]);
    list.push(2);
    expect(db.collection('submissions', () => [])).toEqual([1, 2]);
    db.reset();
    expect(db.prefs('staff')).toEqual(PERSONAS.staff.prefs);
    expect(db.collection('submissions', () => [])).toEqual([]);
  });
});

describe('personas', () => {
  it('maps mock bearer tokens to personas and nothing else', () => {
    for (const id of PERSONA_IDS) expect(personaFromAuthorization(authorizationFor(id))).toBe(id);
    expect(personaFromAuthorization('bearer mock.staff')).toBe('staff');
    expect(personaFromAuthorization('Bearer mock.root')).toBeNull();
    expect(personaFromAuthorization('Basic mock.staff')).toBeNull();
    expect(personaFromAuthorization('Bearer eyJhbGciOi')).toBeNull();
    expect(personaFromAuthorization(null)).toBeNull();
  });

  it('only no-access lacks directory access', () => {
    expect(PERSONA_IDS.filter((id) => !PERSONAS[id].access)).toEqual(['no-access']);
  });
});

describe('injection syntax', () => {
  it('delays', () => {
    expect(parseDelay('800')).toEqual([800, 800]);
    expect(parseDelay('300-1500')).toEqual([300, 1500]);
    expect(parseDelay('real')).toEqual([100, 400]);
    expect(parseDelay('0')).toBeNull();
    expect(pickDelay([300, 1500], () => 0.5)).toBe(900);
    for (const bad of ['fast', '900-100', '70000']) {
      expect(() => parseDelay(bad)).toThrow(InjectSyntaxError);
    }
  });

  it('failures: status, error code or network', () => {
    expect(parseFailWith('503')).toEqual({
      kind: 'status',
      status: 503,
      code: 'service_unavailable',
    });
    expect(parseFailWith('already_decided')).toEqual({
      kind: 'status',
      status: 409,
      code: 'already_decided',
    });
    expect(parseFailWith('offline')).toEqual({ kind: 'network' });
    expect(() => parseFailWith('timeout')).toThrow(InjectSyntaxError);
  });

  it('rules with methods, wildcards and counts round-trip through describe', () => {
    const rules = parseFailRules('GET /districts/*/guide=503x2; /api/v1/me/**=network');
    expect(rules).toEqual([
      {
        method: 'GET',
        path: '/districts/*/guide',
        with: { kind: 'status', status: 503, code: 'service_unavailable' },
        times: 2,
      },
      { method: null, path: '/me/**', with: { kind: 'network' }, times: null },
    ]);
    expect(pathMatches('/districts/*/guide', '/districts/82/guide')).toBe(true);
    expect(pathMatches('/districts/*/guide', '/districts/82/service-points')).toBe(false);
    expect(pathMatches('/me/**', '/me/footprint/82')).toBe(true);
    const described = describeInjectConfig({ ...emptyConfig(), fail: rules });
    expect(parseFailRules(described.fail)).toEqual(rules);
    expect(() => parseFailRules('FETCH /me=503')).toThrow(InjectSyntaxError);
    expect(() => parseFailRules('/me')).toThrow(InjectSyntaxError);
  });
});

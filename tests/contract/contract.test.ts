// @vitest-environment node
// The contract checks itself: it holds what the app calls and marks the rest as later, every example
// validates against its schema, error envelopes agree with api/errors.yaml, rights follow
// api/capabilities.yaml, and the generated tables match the YAML they came from.
import { describe, expect, it } from 'vitest';
import { codeForStatus } from '../../src/api/errors.ts';
import { CAPABILITIES, CAPABILITY_SCOPE } from '../../src/api/generated/capabilities.ts';
import { ERRORS } from '../../src/api/generated/errors.ts';
import { bundleSpec, deref, exampleCases, isObj, makeValidator, METHODS, obj } from './spec.ts';

const spec = bundleSpec();
const validate = makeValidator(spec);
const cases = exampleCases(spec);
const schemas = obj(obj(spec.components).schemas);
const schema = (name: string) => obj(schemas[name], name);

const UI = [
  'session_expired',
  'forbidden',
  'sign_in_error',
  'not_found',
  'toast_refetch',
  'upload_row',
  'upload_retry',
  'field_errors',
  'retry_then_section_error',
  'page_error',
  'silent',
];

interface ErrorRow {
  http: number;
  ui: string;
  retry: boolean;
  message: { bn: string; en: string };
}
const rows = (name: string) => obj(schema(name)['x-errors']) as Record<string, ErrorRow>;
const enumOf = (name: string) => schema(name).enum as string[];

describe('validator', () => {
  const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
  const me = cases.find((c) => c.operation === 'GET /me' && c.status === '200')?.value;

  it('rejects what the contract forbids (so passing examples mean something)', () => {
    const prefs = obj(obj(me).prefs);
    expect(validate(ref('Me'), me)).toBeNull();
    expect(validate(ref('Me'), { ...obj(me), prefs: { ...prefs, theme: 'sepia' } })).toMatch(
      /theme must be equal to one of the allowed values/,
    );
    expect(validate(ref('Me'), { ...obj(me), extra: 1 })).toMatch(
      /must NOT have additional properties/,
    );
    const noId = { ...obj(cases.find((c) => c.status === '404')?.value) };
    delete noId.request_id;
    expect(validate(ref('Problem'), noId)).toMatch(/required property 'request_id'/);
    // Code points, not UTF-16 units or bytes: 16 Bangla code points fit LText16, 17 don't.
    expect(validate(ref('LText16'), { bn: 'ক'.repeat(16), en: null })).toBeNull();
    expect(validate(ref('LText16'), { bn: 'ক'.repeat(17), en: null })).toMatch(
      /must NOT have more than 16 characters/,
    );
    expect(validate(ref('DateTime'), '2026-10-21 10:00')).toMatch(/must match format "date-time"/);
    expect(validate(ref('DistrictId'), '8')).toMatch(/must match pattern/);
  });
});

describe('the contract is what the app calls', () => {
  const sources = import.meta.glob<string>(
    ['../../src/**/*.{ts,tsx}', '!../../src/**/*.test.*', '!../../src/api/generated/**'],
    { query: '?raw', import: 'default', eager: true },
  );
  const CALL = /\.(get|post|put|patch|delete)\(\s*'(\/[^']+)'/gi;
  const called = new Set(
    Object.values(sources).flatMap((text) =>
      [...text.matchAll(CALL)].map(([, method, path]) => `${method?.toLowerCase()} ${path}`),
    ),
  );

  it('every operation is called in src/, or marked x-later: true, never both', () => {
    const wrong = Object.entries(obj(spec.paths)).flatMap(([path, item]) =>
      METHODS.filter((m) => {
        const op = obj(item)[m];
        return isObj(op) && called.has(`${m} ${path}`) === (op['x-later'] === true);
      }).map((m) => `${m} ${path}`),
    );
    expect(wrong).toEqual([]);
    expect(called.size).toBeGreaterThan(20);
  });
});

describe('examples', () => {
  it('cover every example in the spec', () => {
    const used = new Set(cases.map((c) => c.ref).filter(Boolean));
    const all = Object.keys(obj(obj(spec.components).examples));
    expect(all.filter((k) => !used.has(k))).toEqual([]);
    expect(cases.length).toBeGreaterThanOrEqual(all.length);
  });

  it.each(cases.map((c) => [c.name, c] as const))('%s validates', (_name, c) => {
    expect(validate(c.schema, c.value)).toBeNull();
  });
});

describe('error envelopes', () => {
  const errorCases = cases.filter((c) => c.status !== null && !/^2/.test(c.status));

  it('every error response is application/problem+json', () => {
    for (const [path, item] of Object.entries(obj(spec.paths))) {
      for (const m of METHODS) {
        const op = obj(item)[m];
        if (!isObj(op)) continue;
        for (const [status, resp] of Object.entries(obj(op.responses))) {
          if (/^2/.test(status)) continue;
          const content = obj(deref(spec, resp)).content;
          if (content === undefined) continue;
          expect(Object.keys(obj(content)), `${m} ${path} ${status}`).toEqual([
            'application/problem+json',
          ]);
        }
      }
    }
  });

  it.each(errorCases.map((c) => [c.name, c] as const))(
    '%s has a status and code that agree',
    (_name, c) => {
      const p = obj(c.value);
      const status = p.status as number;
      if (c.status === 'default') expect(status).toBeGreaterThanOrEqual(500);
      else expect(status).toBe(Number(c.status));
      const row = ERRORS[p.code as keyof typeof ERRORS];
      expect(row, `code ${String(p.code)}`).toBeDefined();
      expect(row.http === status || (p.code === 'upstream_unavailable' && status === 504)).toBe(
        true,
      );
    },
  );

  it('every operation answers default (5xx) and, unless public, 401', () => {
    for (const [path, item] of Object.entries(obj(spec.paths))) {
      for (const m of METHODS) {
        const op = obj(item)[m];
        if (!isObj(op)) continue;
        const responses = obj(op.responses);
        expect(responses.default, `${m} ${path}`).toBeDefined();
        const isPublic =
          Array.isArray(op.security) && op.security.some((s) => isObj(s) && !Object.keys(s).length);
        if (!isPublic) expect(responses['401'], `${m} ${path}`).toBeDefined();
      }
    }
  });
});

describe('errors.yaml', () => {
  it('lists every code once, with a table row each', () => {
    for (const name of ['ErrorCode', 'ClientErrorCode']) {
      expect(Object.keys(rows(name)).sort()).toEqual([...enumOf(name)].sort());
    }
  });

  it('rows are well formed', () => {
    for (const [code, r] of Object.entries({ ...rows('ErrorCode'), ...rows('ClientErrorCode') })) {
      expect(UI, code).toContain(r.ui);
      expect(typeof r.retry, code).toBe('boolean');
      expect(r.message.bn.length, code).toBeGreaterThan(0);
      expect([...r.message.bn].length, code).toBeLessThanOrEqual(200);
      expect(r.message.en.length, code).toBeGreaterThan(0);
    }
    for (const [code, r] of Object.entries(rows('ErrorCode'))) {
      expect(r.http >= 400 && r.http <= 599, code).toBe(true);
      // Only 429, 502, 503 and 504 are repeated.
      expect(r.retry, code).toBe([429, 502, 503].includes(r.http));
    }
    for (const [code, r] of Object.entries(rows('ClientErrorCode'))) {
      expect(r.http, code).toBe(0);
    }
  });

  it('the status fallback picks a code with that status', () => {
    const statuses = new Set(Object.values(rows('ErrorCode')).map((r) => r.http));
    for (const s of statuses) expect(ERRORS[codeForStatus(s)].http, String(s)).toBe(s);
    expect(codeForStatus(504)).toBe('upstream_unavailable');
    expect(codeForStatus(418)).toBe('bad_request');
    expect(codeForStatus(507)).toBe('internal_error');
  });

  it('src/api/generated/errors.ts matches the YAML', () => {
    const fromYaml = { ...rows('ErrorCode'), ...rows('ClientErrorCode') };
    expect(Object.keys(ERRORS)).toEqual(Object.keys(fromYaml));
    for (const [code, r] of Object.entries(fromYaml)) {
      expect(ERRORS[code as keyof typeof ERRORS], code).toEqual({
        http: r.http,
        ui: r.ui,
        retry: r.retry,
        message: r.message,
      });
    }
  });
});

describe('capabilities.yaml', () => {
  interface CapRow {
    scope: string;
    meaning: string;
  }
  const capRows = obj(schema('Capability')['x-capabilities']) as Record<string, CapRow>;
  const grant = new RegExp(schema('CapabilityGrant').pattern as string);

  it('lists every capability once, with a scope', () => {
    expect(Object.keys(capRows).sort()).toEqual([...enumOf('Capability')].sort());
    for (const [c, r] of Object.entries(capRows)) {
      expect(['none', 'district'], c).toContain(r.scope);
      expect(r.meaning.length, c).toBeGreaterThan(0);
    }
  });

  it('every grant in the /me examples follows the scope grammar', () => {
    const meCases = cases.filter((c) => c.operation === 'GET /me' && c.status === '200');
    expect(meCases.length).toBeGreaterThanOrEqual(2);
    for (const c of meCases) {
      for (const g of obj(c.value).capabilities as string[]) {
        expect(g, c.name).toMatch(grant);
        const [action = '', qualifier] = g.split(':');
        const row = capRows[action];
        expect(row, `${g} in ${c.name}`).toBeDefined();
        if (!row) continue;
        if (row.scope === 'none') expect(qualifier, g).toBeUndefined();
        if (row.scope === 'district') expect(qualifier, g).toMatch(/^([0-9]{2}|\*)$/);
      }
    }
  });

  it('src/api/generated/capabilities.ts matches the YAML', () => {
    expect([...CAPABILITIES]).toEqual(enumOf('Capability'));
    for (const [c, r] of Object.entries(capRows)) {
      expect(CAPABILITY_SCOPE[c as keyof typeof CAPABILITY_SCOPE], c).toBe(r.scope);
    }
  });
});

describe('conventions', () => {
  it('prefs carry the theme (system | light | dark, default system)', () => {
    expect(schema('Theme').enum).toEqual(['system', 'light', 'dark']);
    expect(schema('Theme').default).toBe('system');
    expect(schema('Prefs').required).toContain('theme');
    expect(Object.keys(obj(schema('PrefsUpdate').properties))).toContain('theme');
  });

  it('cursor-paginated lists take limit + cursor and return {items, next_cursor, total}', () => {
    for (const [path, item] of Object.entries(obj(spec.paths))) {
      const op = obj(item).get;
      if (!isObj(op) || !Array.isArray(op.parameters)) continue;
      const names = op.parameters.map((p) => obj(deref(spec, p)).name);
      if (!names.includes('cursor')) continue;
      expect(names, path).toContain('limit');
      const ok = obj(obj(obj(obj(op.responses)['200']).content)['application/json']).schema;
      const page = obj(deref(spec, ok), path);
      expect(page.required, path).toEqual(['items', 'next_cursor', 'total']);
    }
  });

  it('every POST takes an Idempotency-Key', () => {
    for (const [path, item] of Object.entries(obj(spec.paths))) {
      const op = obj(item).post;
      if (!isObj(op)) continue;
      const names = (Array.isArray(op.parameters) ? op.parameters : []).map(
        (p) => obj(deref(spec, p)).name,
      );
      expect(names, `POST ${path}`).toContain('Idempotency-Key');
    }
  });
});

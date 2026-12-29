// @vitest-environment node
// The contract against a real server (docs/BACKEND-HANDOVER.md, section 9):
//
//   CONTRACT_BASE_URL=https://staging.example.org/api/v1 CONTRACT_TOKEN=<persona token> \
//     corepack pnpm test:contract
//
// Optional: CONTRACT_DISTRICT (default 82, Rajbari, the fixture district). Read-only: it only
// sends GETs. Skipped when CONTRACT_BASE_URL is not set.
import { describe, expect, it } from 'vitest';
import { searchCases, wrongWith, type SearchAnswer } from './search-cases.ts';
import { bundleSpec, makeValidator, obj } from './spec.ts';

const BASE = process.env.CONTRACT_BASE_URL?.replace(/\/$/, '');
const TOKEN = process.env.CONTRACT_TOKEN;
const D = process.env.CONTRACT_DISTRICT ?? '82';

describe.skipIf(!BASE)('live backend', () => {
  const spec = BASE ? bundleSpec() : {};
  const validate = BASE ? makeValidator(spec) : () => null;
  const headers = (): Record<string, string> => ({
    Accept: 'application/json',
    'Accept-Language': 'bn',
    'X-Request-Id': crypto.randomUUID(),
    ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
  });
  const okSchema = (template: string) =>
    obj(
      obj(obj(obj(obj(obj(obj(spec.paths)[template]).get).responses)['200']).content)[
        'application/json'
      ],
    ).schema;

  const reads: [template: string, url: string][] = [
    ['/me', '/me'],
    ['/me/footprint', '/me/footprint'],
    ['/me/corrections', '/me/corrections'],
    ['/me/stories', '/me/stories'],
    ['/admin-areas', '/admin-areas'],
    ['/atlas', '/atlas'],
    ['/service-points/map', '/service-points/map'],
    ['/service-points/search', '/service-points/search?q=savar'],
    ['/districts/{district_id}/service-points', `/districts/${D}/service-points`],
    ['/districts/{district_id}/guide', `/districts/${D}/guide`],
    ['/geo/districts/{district_id}', `/geo/districts/${D}`],
    ['/game/today', '/game/today'],
    ['/game/board', '/game/board'],
    ['/account/options', '/account/options'],
    ['/account/profile', '/account/profile'],
  ];

  it.each(reads)('GET %s matches the contract', async (template, url) => {
    const res = await fetch(`${BASE}${url}`, { headers: headers() });
    expect(res.status, url).toBe(200);
    expect(validate(okSchema(template), await res.json())).toBeNull();
  });

  it.each(['/me/corrections', '/me/stories'])('%s: what is declined says why', async (url) => {
    const res = await fetch(`${BASE}${url}`, { headers: headers() });
    const { items } = (await res.json()) as { items: { status: string; note: string | null }[] };
    expect(items.filter((x) => x.status === 'declined' && !x.note)).toEqual([]);
  });

  // The centres are named by their ids in handover/seed/centres.json.
  it.each(searchCases.map((c) => [c.q, c.why, c] as const))(
    'search finds what it must: %s (%s)',
    async (q, _why, c) => {
      const url = `${BASE}/service-points/search?q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { headers: headers() });
      expect(res.status).toBe(200);
      expect(wrongWith(c, (await res.json()) as SearchAnswer)).toEqual([]);
    },
  );

  it('a missing district is a problem+json 404 that echoes X-Request-Id', async () => {
    const h = headers();
    const res = await fetch(`${BASE}/districts/00/guide`, { headers: h });
    expect(res.status).toBe(404);
    expect(res.headers.get('Content-Type')).toMatch(/^application\/problem\+json/);
    expect(res.headers.get('X-Request-Id')).toBe(h['X-Request-Id']);
    const body: unknown = await res.json();
    expect(validate({ $ref: '#/components/schemas/Problem' }, body)).toBeNull();
    expect(obj(body).code).toBe('not_found');
  });

  it('an unknown query parameter is 400 unknown_parameter', async () => {
    const res = await fetch(`${BASE}/atlas?page=2`, { headers: headers() });
    expect(res.status).toBe(400);
    expect(obj(await res.json()).code).toBe('unknown_parameter');
  });
});

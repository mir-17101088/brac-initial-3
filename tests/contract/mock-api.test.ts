// @vitest-environment node
// The mock API against the contract: answers validate against the schema of their operation and status,
// and the conventions hold (problem+json, request id, ETag/304, unknown parameters, auth, idempotency,
// injection, control endpoints).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { route, json as mockJson } from '../../mocks/core/kit.ts';
import {
  authorizationFor,
  db,
  PERSONA_IDS,
  PERSONAS,
  useMockApi,
  type PersonaId,
} from '../../mocks/node.ts';
import { bundleSpec, deref, makeValidator, obj, type Obj } from './spec.ts';

const spec = bundleSpec();
const validate = makeValidator(spec);
const server = useMockApi();

const ORIGIN = 'https://app.test';
const BASE = `${ORIGIN}/api/v1`;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

interface CallOptions {
  persona?: PersonaId | null;
  headers?: Record<string, string>;
  body?: unknown;
}

/**
 * Reads the whole answer at once. One left unread keeps its socket open, and when the garbage collector
 * drops it, Node's fetch throws outside any test ("unhandled error").
 */
async function call(method: string, path: string, opts: CallOptions = {}): Promise<Response> {
  const persona = opts.persona === undefined ? 'staff' : opts.persona;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(persona ? { Authorization: authorizationFor(persona) } : {}),
    ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...opts.headers,
  };
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  const body = await res.arrayBuffer();
  return new Response(body.byteLength ? body : null, { status: res.status, headers: res.headers });
}

const get = (path: string, opts?: CallOptions) => call('GET', path, opts);

/** The OpenAPI path template a concrete path belongs to ("/districts/82" → "/districts/{district_id}"). */
function templateOf(path: string): string {
  const bare = path.split('?')[0] ?? path;
  const templates = Object.keys(obj(spec.paths));
  const hit = templates.find((t) => {
    const re = new RegExp(`^${t.replace(/\{[^}]+\}/g, '[^/]+')}$`);
    return re.test(bare);
  });
  if (!hit) throw new Error(`no path template for ${path}`);
  return hit;
}

/**
 * Checks a response against the spec: the status is one the operation documents (or its
 * `default`), the media type matches, and the body validates against that schema.
 */
async function expectContract(res: Response, method: string, path: string): Promise<unknown> {
  const op = obj(obj(obj(spec.paths)[templateOf(path)])[method.toLowerCase()], `${method} ${path}`);
  const responses = obj(op.responses);
  const r = obj(deref(spec, responses[String(res.status)] ?? responses.default), `${res.status}`);
  if (res.status === 204 || res.status === 304) return null;
  const type = (res.headers.get('Content-Type') ?? '').split(';')[0] ?? '';
  const content = obj(r.content, `${method} ${path} ${res.status} content`);
  const media = obj(content[type], `${method} ${path} ${res.status} ${type}`);
  const body: unknown = await res.json();
  expect(validate(media.schema, body), `${method} ${path} ${res.status}`).toBeNull();
  return body;
}

async function expectProblem(res: Response, status: number, code: string): Promise<Obj> {
  expect(res.status).toBe(status);
  expect(res.headers.get('Content-Type')).toMatch(/^application\/problem\+json/);
  const body = obj(await res.json());
  expect(validate({ $ref: '#/components/schemas/Problem' }, body)).toBeNull();
  expect(body.code).toBe(code);
  expect(body.request_id).toBe(res.headers.get('X-Request-Id'));
  return body;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('sample files through the mock API', () => {
  it('the areas and all 64 district maps match the contract and can be revalidated', async () => {
    const maps = db.districtIds().map((id) => `/geo/districts/${id}`);
    expect(maps).toHaveLength(64);
    for (const path of ['/admin-areas', ...maps]) {
      const res = await get(path);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('ETag')).toMatch(/^W\/"[0-9a-f]{8}"$/);
      expect(res.headers.get('Cache-Control')).toBe('private, no-cache');
      await expectContract(res, 'GET', path);
    }
  }, 30_000); // 64 files: more than five seconds on a busy computer

  it('missing and malformed district ids; a district without a guide', async () => {
    await expectProblem(await get('/geo/districts/00'), 404, 'not_found');
    await expectProblem(await get('/geo/districts/rajbari'), 400, 'bad_request');
    await expectContract(await get('/districts/01/guide'), 'GET', '/districts/01/guide');
    await expectProblem(await get('/districts/01/guide'), 404, 'not_found');
  });
});

describe('GET /me and PATCH /me/prefs', () => {
  const withAccess = PERSONA_IDS.filter((id) => PERSONAS[id].access);

  it.each(withAccess)('%s gets its user, capabilities and preferences', async (id) => {
    const me = obj(await expectContract(await get('/me', { persona: id }), 'GET', '/me'));
    expect(me.user).toEqual(PERSONAS[id].user);
    expect(me.capabilities).toEqual(PERSONAS[id]['capabilities']);
  });

  it('the api/examples/me.yaml personas are the contract examples', () => {
    const examples = obj(obj(obj(spec.components).examples));
    for (const id of ['staff', 'moderator'] as const) {
      const ex = obj(obj(examples[`me-${id}`]).value);
      expect(ex.user, id).toEqual(PERSONAS[id].user);
      expect(ex.capabilities, id).toEqual(PERSONAS[id]['capabilities']);
    }
  });

  it('no token → 401; no-access → 403 account_not_permitted', async () => {
    const none = await get('/me', { persona: null });
    expect(none.headers.get('WWW-Authenticate')).toBe('Bearer');
    await expectProblem(none, 401, 'unauthenticated');
    await expectProblem(
      await get('/me', { headers: { Authorization: 'Bearer real-looking-token' }, persona: null }),
      401,
      'unauthenticated',
    );
    const res = await get('/me', { persona: 'no-access' });
    await expectContract(res.clone(), 'GET', '/me');
    const p = await expectProblem(res, 403, 'account_not_permitted');
    expect(p.message).toEqual({
      bn: 'এই অ্যাকাউন্টে ডিরেক্টরি ব্যবহারের অনুমতি নেই',
      en: "This account doesn't have access to the directory",
    });
  });

  it('no-access is forbidden everywhere else; no token is 401 everywhere', async () => {
    await expectProblem(await get('/atlas', { persona: 'no-access' }), 403, 'forbidden');
    await expectProblem(
      await get('/districts/82/guide', { persona: null }),
      401,
      'unauthenticated',
    );
  });

  it('PATCH /me/prefs changes only what is sent, until reset', async () => {
    const res = await call('PATCH', '/me/prefs', { body: { theme: 'dark', lang: 'en' } });
    expect(res.status).toBe(200);
    const prefs = obj(await expectContract(res, 'PATCH', '/me/prefs'));
    expect(prefs).toEqual({ ...PERSONAS.staff.prefs, theme: 'dark', lang: 'en' });
    expect(obj(await (await get('/me')).json()).prefs).toEqual(prefs);
    // Another persona is untouched.
    expect(obj(await (await get('/me', { persona: 'moderator' })).json()).prefs).toEqual(
      PERSONAS.moderator.prefs,
    );
    expect((await fetch(`${ORIGIN}/__mock/reset`, { method: 'POST' })).status).toBe(204);
    expect(obj(await (await get('/me')).json()).prefs).toEqual(PERSONAS.staff.prefs);
  });

  it('PATCH /me/prefs validation', async () => {
    const bad = await call('PATCH', '/me/prefs', { body: { lang: 'fr', data_saver: 'yes' } });
    await expectContract(bad.clone(), 'PATCH', '/me/prefs');
    const p = await expectProblem(bad, 422, 'validation_failed');
    expect(p.errors).toEqual([
      expect.objectContaining({ field: 'lang', code: 'invalid_value' }),
      expect.objectContaining({ field: 'data_saver', code: 'invalid_value' }),
    ]);
    await expectProblem(await call('PATCH', '/me/prefs', { body: {} }), 400, 'bad_request');
    await expectProblem(
      await call('PATCH', '/me/prefs', { body: { font: 'x' } }),
      400,
      'bad_request',
    );
    await expectProblem(await call('PATCH', '/me/prefs', { body: [1] }), 400, 'bad_request');
    await expectProblem(
      await call('PATCH', '/me/prefs', {
        headers: { 'Content-Type': 'text/plain' },
        body: { theme: 'dark' },
      }),
      415,
      'unsupported_media_type',
    );
    await expectProblem(
      await call('PATCH', '/me/prefs', { persona: 'no-access', body: { theme: 'dark' } }),
      403,
      'account_not_permitted',
    );
  });
});

describe('conventions', () => {
  it('echoes X-Request-Id, in the header and the problem body; makes one when missing', async () => {
    const id = 'c4d5e6f7-0819-4a2b-b3c4-d5e6f708192a';
    expect(
      (await get('/atlas', { headers: { 'X-Request-Id': id } })).headers.get('X-Request-Id'),
    ).toBe(id);
    const p = await expectProblem(
      await get('/districts/00/guide', { headers: { 'X-Request-Id': id } }),
      404,
      'not_found',
    );
    expect(p.request_id).toBe(id);
    expect((await get('/atlas')).headers.get('X-Request-Id')).toMatch(UUID_V4);
    expect(
      (await get('/atlas', { headers: { 'X-Request-Id': 'x'.repeat(65) } })).headers.get(
        'X-Request-Id',
      ),
    ).toMatch(UUID_V4);
  });

  it('ETag + If-None-Match → 304 with no body', async () => {
    const first = await get('/atlas');
    const etag = first.headers.get('ETag') ?? '';
    const second = await get('/atlas', { headers: { 'If-None-Match': etag } });
    expect(second.status).toBe(304);
    expect(second.headers.get('ETag')).toBe(etag);
    expect(await second.text()).toBe('');
    expect((await get('/atlas', { headers: { 'If-None-Match': 'W/"00000000"' } })).status).toBe(
      200,
    );
  });

  it('unknown query parameters → 400 unknown_parameter; known ones pass', async () => {
    const res = await get('/atlas?page=2');
    await expectContract(res.clone(), 'GET', '/atlas');
    const p = await expectProblem(res, 400, 'unknown_parameter');
    expect(p.detail).toBe('Unknown query parameter: page.');
    expect((await get('/service-points/search?q=savar')).status).toBe(200);
    await expectProblem(await get('/service-points/search?q=savar&q=dhaka'), 400, 'bad_request');
  });

  it('a route nobody handles yet is a problem 404 that says so', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const res = await get('/review/items');
    const p = await expectProblem(res, 404, 'not_found');
    expect(p.detail).toBe('No mock handler yet: GET /review/items');
    expect(warn).toHaveBeenCalledWith('[mock api] no mock handler yet: GET /review/items');
  });

  it('Idempotency-Key: same body → the stored response, different body → 422', async () => {
    let n = 0;
    server.use(
      route('post', '/__test/echo', { auth: 'public' }, async (ctx) =>
        mockJson(ctx, { n: ++n, body: (await ctx.request.json()) as unknown }, { status: 201 }),
      ),
    );
    const key = { 'Idempotency-Key': 'a1b2c3d4-0000-4000-8000-000000000001' };
    const a = await call('POST', '/__test/echo', { headers: key, body: { x: 1 } });
    const b = await call('POST', '/__test/echo', { headers: key, body: { x: 1 } });
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(await b.json()).toEqual(await a.json());
    expect(b.headers.get('Idempotent-Replayed')).toBe('true');
    expect(n).toBe(1);
    await expectProblem(
      await call('POST', '/__test/echo', { headers: key, body: { x: 2 } }),
      422,
      'idempotency_key_reused',
    );
    await expectProblem(
      await call('POST', '/__test/echo', { headers: { 'Idempotency-Key': 'bad key!' }, body: {} }),
      400,
      'bad_request',
    );
    // Another persona's key space is its own.
    expect(
      (await call('POST', '/__test/echo', { persona: 'moderator', headers: key, body: { x: 2 } }))
        .status,
    ).toBe(201);
  });

  it('a public route answers without a token; a throwing handler is a 500 problem', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    server.use(
      route('get', '/__test/public', { auth: 'public' }, (ctx) =>
        mockJson(ctx, { who: ctx.persona?.id ?? null }),
      ),
      route('get', '/__test/throws', { auth: 'public' }, () => {
        throw new Error('boom');
      }),
    );
    expect(await (await get('/__test/public', { persona: null })).json()).toEqual({ who: null });
    expect(await (await get('/__test/public', { persona: 'moderator' })).json()).toEqual({
      who: 'moderator',
    });
    await expectProblem(await get('/__test/throws'), 500, 'internal_error');
    expect(error).toHaveBeenCalled();
  });
});

describe('failure and latency injection', () => {
  it('per request: __fail / X-Mock-Fail, with Retry-After on 503', async () => {
    const res = await get('/atlas?__fail=503');
    expect(res.headers.get('Retry-After')).toBe('1');
    const p = await expectProblem(res, 503, 'service_unavailable');
    expect(p.retry_after).toBe(1);
    await expectProblem(
      await get('/atlas', { headers: { 'X-Mock-Fail': 'rate_limited' } }),
      429,
      'rate_limited',
    );
    await expect(get('/atlas?__fail=network')).rejects.toThrow();
    await expectProblem(await get('/atlas?__fail=teapot'), 400, 'bad_request');
  });

  it('per request: __delay / X-Mock-Delay', async () => {
    const t0 = Date.now();
    expect((await get('/atlas?__delay=60')).status).toBe(200);
    expect(Date.now() - t0).toBeGreaterThanOrEqual(50);
    await expectProblem(
      await get('/atlas', { headers: { 'X-Mock-Delay': 'slow' } }),
      400,
      'bad_request',
    );
  });

  it('run time: /__mock/config rules count down; DELETE turns them off', async () => {
    const config = (init?: RequestInit) => fetch(`${ORIGIN}/__mock/config`, init);
    const put = await config({
      method: 'PUT',
      body: JSON.stringify({ fail: 'GET /districts/*/guide=503x2; /atlas=not_found' }),
    });
    expect(await put.json()).toEqual({
      delay: '0',
      fail: 'GET /districts/*/guide=service_unavailable x2; /atlas=not_found',
      fail_rate: 0,
    });
    await expectProblem(await get('/districts/82/guide'), 503, 'service_unavailable');
    await expectProblem(await get('/districts/82/guide'), 503, 'service_unavailable');
    expect((await get('/districts/82/guide')).status).toBe(200);
    await expectProblem(await get('/atlas'), 404, 'not_found');
    expect((await get('/admin-areas')).status).toBe(200);
    expect(await (await config()).json()).toEqual({
      delay: '0',
      fail: '/atlas=not_found',
      fail_rate: 0,
    });
    expect((await config({ method: 'DELETE' })).status).toBe(200);
    expect((await get('/atlas')).status).toBe(200);
  });

  it('fail_rate, network rules and bad config', async () => {
    const put = (body: string) => fetch(`${ORIGIN}/__mock/config`, { method: 'PUT', body });
    expect((await put(JSON.stringify({ fail_rate: 1 }))).status).toBe(200);
    await expectProblem(await get('/atlas'), 503, 'service_unavailable');
    expect((await put(JSON.stringify({ fail_rate: 0, fail: '/me=network' }))).status).toBe(200);
    await expect(get('/me')).rejects.toThrow();
    expect((await get('/atlas')).status).toBe(200);
    for (const bad of ['{"delay":"soon"}', '{"colour":1}', 'not json', '[]', '{"fail":"/me"}']) {
      expect((await put(bad)).status, bad).toBe(400);
    }
  });

  it('GET /__mock lists the personas with ready Authorization values', async () => {
    const info = obj(await (await fetch(`${ORIGIN}/__mock`)).json());
    expect(info.personas).toEqual(
      PERSONA_IDS.map((id) => ({
        id,
        access: PERSONAS[id].access,
        authorization: `Bearer mock.${id}`,
      })),
    );
  });
});

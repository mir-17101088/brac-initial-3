// @vitest-environment node
// Node's own fetch/Request/AbortController (jsdom's AbortSignal doesn't mix with undici).
import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import type { ApiAuth } from './auth.ts';
import { createApiClient, type ApiClientOptions } from './client.ts';
import { ApiError } from './errors.ts';
import type { Me } from './types.ts';

const BASE = 'https://app.test/api/v1';
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type Handler = (req: Request) => Response | Promise<Response>;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

const problem = (
  status: number,
  code: string,
  extra: Record<string, unknown> = {},
  headers: Record<string, string> = {},
) =>
  new Response(
    JSON.stringify({
      type: 'about:blank',
      title: 'x',
      status,
      code,
      request_id: 'srv-1',
      ...extra,
    }),
    { status, headers: { 'Content-Type': 'application/problem+json', ...headers } },
  );

const ME: Me = {
  user: {
    id: 'usr_staff_demo',
    name: 'নমুনা কর্মী',
    pin: '100245',
    designation: null,
    programme: null,
    email: null,
    posting_district_id: '82',
  },
  capabilities: ['content.read'],
  prefs: {
    lang: 'bn',
    theme: 'system',
    data_saver: false,
    footprint_visibility: 'private',
    email_notifications: true,
  },
};

/** Handlers answer the calls in order; the last one repeats. */
function setup(handlers: Handler[], extra: Partial<ApiClientOptions> = {}) {
  const calls: Request[] = [];
  const delays: number[] = [];
  const api = createApiClient({
    baseUrl: BASE,
    getLang: () => 'bn',
    isOnline: () => true,
    random: () => 0.5, // no jitter
    sleep: (ms) => {
      delays.push(ms);
      return Promise.resolve();
    },
    fetch: (req) => {
      calls.push(req);
      const h = handlers[Math.min(calls.length, handlers.length) - 1];
      if (!h) throw new Error('no handler');
      return Promise.resolve(h(req));
    },
    ...extra,
  });
  return { api, calls, delays };
}

async function caught(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ApiError) return e;
    throw e;
  }
  throw new Error('expected an ApiError');
}

const call = (calls: Request[], i: number): Request => {
  const r = calls[i];
  if (!r) throw new Error(`no call ${i}`);
  return r;
};

describe('requests', () => {
  it('returns the typed body and sends the standard headers', async () => {
    const { api, calls } = setup([() => json(ME)]);
    const me = await api.get('/me');
    expectTypeOf(me).toEqualTypeOf<Me>();
    expect(me.prefs.theme).toBe('system');
    const req = call(calls, 0);
    expect(req.url).toBe(`${BASE}/me`);
    expect(req.method).toBe('GET');
    expect(req.headers.get('X-Request-Id')).toMatch(UUID_V4);
    expect(req.headers.get('Accept-Language')).toBe('bn');
    expect(req.headers.get('Idempotency-Key')).toBeNull();
    expect(req.headers.get('Authorization')).toBeNull();
  });

  it('follows the UI language on every request', async () => {
    let lang: 'bn' | 'en' = 'bn';
    const { api, calls } = setup([() => json(ME)], { getLang: () => lang });
    await api.get('/me');
    lang = 'en';
    await api.get('/me');
    expect(calls.map((r) => r.headers.get('Accept-Language'))).toEqual(['bn', 'en']);
  });

  it('fills path and query parameters', async () => {
    const { api, calls } = setup([() => json({ items: [], next_cursor: null, total: 0 })]);
    await api.get('/review/items', {
      params: { query: { status: 'waiting', district_id: '82', limit: 12 } },
    });
    await api.get('/districts/{district_id}/guide', { params: { path: { district_id: '82' } } });
    const q = new URL(call(calls, 0).url).searchParams;
    expect(Object.fromEntries(q)).toEqual({ status: 'waiting', district_id: '82', limit: '12' });
    expect(call(calls, 1).url).toBe(`${BASE}/districts/82/guide`);
  });

  it('sends JSON bodies and resolves 204 with undefined', async () => {
    const { api, calls } = setup([
      () => json({ lang: 'en', theme: 'dark' }),
      () => new Response(null, { status: 204 }),
    ]);
    await api.patch('/me/prefs', { body: { theme: 'dark' } });
    expect(await call(calls, 0).text()).toBe('{"theme":"dark"}');
    expect(call(calls, 0).headers.get('Content-Type')).toBe('application/json');
    const gone = await api.delete('/me/footprint/{district_id}', {
      params: { path: { district_id: '82' }, query: { marked_at: '2026-10-21T10:00:00+06:00' } },
    });
    expect(gone).toBeUndefined();
  });

  it('puts one Idempotency-Key on every POST and keeps a caller-provided one', async () => {
    const { api, calls } = setup([() => json({ file_id: 'fil_1' }, 201)]);
    const body = {
      name: 'a.jpg',
      mime: 'image/jpeg',
      bytes: 10,
      purpose: 'submission_attachment',
    } as const;
    await api.post('/uploads', { body });
    await api.post('/uploads', { body, params: { header: { 'Idempotency-Key': 'outbox-key-1' } } });
    expect(call(calls, 0).headers.get('Idempotency-Key')).toMatch(UUID_V4);
    expect(call(calls, 1).headers.get('Idempotency-Key')).toBe('outbox-key-1');
  });
});

describe('auth', () => {
  it('adds the bearer token', async () => {
    const auth: ApiAuth = { getAccessToken: () => Promise.resolve('tok-1') };
    const { api, calls } = setup([() => json(ME)], { auth });
    await api.get('/me');
    expect(call(calls, 0).headers.get('Authorization')).toBe('Bearer tok-1');
  });

  it('cookie mode: credentials include, CSRF header on writes only', async () => {
    const auth: ApiAuth = {
      getAccessToken: () => Promise.resolve(null),
      credentials: 'include',
      getCsrfToken: () => 'csrf-1',
    };
    const { api, calls } = setup([() => json(ME)], { auth });
    await api.get('/me');
    await api.patch('/me/prefs', { body: { lang: 'en' } });
    expect(call(calls, 0).credentials).toBe('include');
    expect(call(calls, 0).headers.get('X-CSRF-Token')).toBeNull();
    expect(call(calls, 0).headers.get('Authorization')).toBeNull();
    expect(call(calls, 1).headers.get('X-CSRF-Token')).toBe('csrf-1');
  });

  it('401: renews once and replays with the new token', async () => {
    let token = 'old';
    const renew = vi.fn(() => {
      token = 'new';
      return Promise.resolve(true);
    });
    const onSessionExpired = vi.fn();
    const auth: ApiAuth = { getAccessToken: () => Promise.resolve(token), renew, onSessionExpired };
    const { api, calls } = setup([() => problem(401, 'unauthenticated'), () => json(ME)], { auth });
    await expect(api.get('/me')).resolves.toEqual(ME);
    expect(renew).toHaveBeenCalledTimes(1);
    expect(onSessionExpired).not.toHaveBeenCalled();
    expect(calls.map((r) => r.headers.get('Authorization'))).toEqual(['Bearer old', 'Bearer new']);
  });

  it('401 after the replay: session expired, no second renew', async () => {
    const renew = vi.fn(() => Promise.resolve(true));
    const onSessionExpired = vi.fn();
    const auth: ApiAuth = { getAccessToken: () => Promise.resolve('t'), renew, onSessionExpired };
    const { api, calls } = setup([() => problem(401, 'unauthenticated')], { auth });
    const err = await caught(api.get('/me'));
    expect(err.code).toBe('unauthenticated');
    expect(err.ui).toBe('session_expired');
    expect(calls).toHaveLength(2);
    expect(renew).toHaveBeenCalledTimes(1);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('401 when the renew fails: session expired without a replay', async () => {
    const onSessionExpired = vi.fn();
    const auth: ApiAuth = {
      getAccessToken: () => Promise.resolve('t'),
      renew: () => Promise.reject(new Error('refresh token revoked')),
      onSessionExpired,
    };
    const { api, calls } = setup([() => problem(401, 'unauthenticated')], { auth });
    expect((await caught(api.get('/me'))).status).toBe(401);
    expect(calls).toHaveLength(1);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('concurrent 401s share one renew', async () => {
    let release: (ok: boolean) => void = () => {};
    const renew = vi.fn(
      () =>
        new Promise<boolean>((r) => {
          release = r;
        }),
    );
    const auth: ApiAuth = { getAccessToken: () => Promise.resolve('t'), renew };
    let n = 0;
    const { api } = setup([() => (++n <= 2 ? problem(401, 'unauthenticated') : json(ME))], {
      auth,
    });
    const both = Promise.all([api.get('/me'), api.get('/me')]);
    await vi.waitFor(() => expect(renew).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 10));
    release(true);
    await expect(both).resolves.toEqual([ME, ME]);
    expect(renew).toHaveBeenCalledTimes(1);
  });
});

describe('retries', () => {
  it('retries a GET on 503 twice at 1 s and 3 s, then fails', async () => {
    const { api, calls, delays } = setup([() => problem(503, 'service_unavailable')]);
    const err = await caught(api.get('/atlas'));
    expect(calls).toHaveLength(3);
    expect(delays).toEqual([1000, 3000]);
    expect(err).toMatchObject({
      status: 503,
      code: 'service_unavailable',
      ui: 'retry_then_section_error',
      retryable: true,
      requestId: 'srv-1',
      operation: 'GET /atlas',
    });
    expect(err.message).toBe('GET /atlas failed: 503 service_unavailable');
  });

  it('a new X-Request-Id per attempt, one Idempotency-Key for all of a POST', async () => {
    const { api, calls } = setup([
      () => problem(502, 'upstream_unavailable'),
      () => json({ file_id: 'fil_1' }, 201),
    ]);
    const body = {
      name: 'a.jpg',
      mime: 'image/jpeg',
      bytes: 10,
      purpose: 'submission_attachment',
    } as const;
    await api.post('/uploads', { body });
    const [a, b] = [call(calls, 0), call(calls, 1)];
    expect(a.headers.get('Idempotency-Key')).toBe(b.headers.get('Idempotency-Key'));
    expect(a.headers.get('X-Request-Id')).not.toBe(b.headers.get('X-Request-Id'));
    expect(await b.text()).toContain('"a.jpg"');
  });

  it('jitter stays within ±30%', async () => {
    const lo = setup([() => problem(503, 'service_unavailable')], { random: () => 0 });
    await caught(lo.api.get('/atlas'));
    const hi = setup([() => problem(503, 'service_unavailable')], { random: () => 0.9999 });
    await caught(hi.api.get('/atlas'));
    expect(lo.delays).toEqual([700, 2100]);
    expect(hi.delays.map((d) => Math.round(d / 10) * 10)).toEqual([1300, 3900]);
  });

  it('honours Retry-After, capped at 30 s', async () => {
    const a = setup([
      () => problem(429, 'rate_limited', {}, { 'Retry-After': '5' }),
      () => json(ME),
    ]);
    await a.api.get('/me');
    expect(a.delays).toEqual([5000]);
    const b = setup([() => problem(503, 'service_unavailable', {}, { 'Retry-After': '120' })]);
    const err = await caught(b.api.get('/me'));
    expect(b.delays).toEqual([30000, 30000]);
    expect(err.retryAfter).toBe(120);
  });

  it('never retries 500 or other 4xx', async () => {
    const a = setup([() => problem(500, 'internal_error')]);
    expect(await caught(a.api.get('/atlas'))).toMatchObject({
      code: 'internal_error',
      retryable: false,
      ui: 'page_error',
    });
    expect(a.calls).toHaveLength(1);
    const b = setup([() => problem(404, 'not_found')]);
    expect((await caught(b.api.get('/atlas'))).code).toBe('not_found');
    expect(b.calls).toHaveLength(1);
  });

  it('never retries a PATCH (not idempotent, no key)', async () => {
    const { api, calls } = setup([() => problem(503, 'service_unavailable')]);
    await caught(api.patch('/me/prefs', { body: { lang: 'en' } }));
    expect(calls).toHaveLength(1);
  });

  it('retries idempotent PUT and DELETE', async () => {
    const { api, calls } = setup([
      () => problem(504, 'upstream_unavailable'),
      () => new Response(null, { status: 204 }),
    ]);
    await api.delete('/account/session');
    expect(calls).toHaveLength(2);
  });

  it('network errors retry, then become network_error', async () => {
    const { api, calls } = setup([() => Promise.reject(new TypeError('Failed to fetch'))]);
    const err = await caught(api.get('/atlas'));
    expect(calls).toHaveLength(3);
    expect(err).toMatchObject({ status: 0, code: 'network_error', retryable: true });
    expect(err.requestId).toMatch(UUID_V4);
  });

  it('spends no retries while offline', async () => {
    const { api, calls, delays } = setup([() => Promise.reject(new TypeError('Failed to fetch'))], {
      isOnline: () => false,
    });
    expect((await caught(api.get('/atlas'))).code).toBe('network_error');
    expect(calls).toHaveLength(1);
    expect(delays).toEqual([]);
  });
});

describe('timeouts and aborts', () => {
  const hang: Handler = (req) =>
    new Promise((_, reject) => {
      req.signal.addEventListener('abort', () =>
        reject(new DOMException('The operation was aborted.', 'AbortError')),
      );
    });

  it('times out a read and retries it', async () => {
    const { api, calls } = setup([hang], { timeouts: { readMs: 20 } });
    const err = await caught(api.get('/atlas'));
    expect(err.code).toBe('timeout');
    expect(calls).toHaveLength(3);
  });

  it('a caller abort is silent and never retried', async () => {
    const { api, calls } = setup([hang]);
    const ctrl = new AbortController();
    const p = api.get('/atlas', { signal: ctrl.signal });
    setTimeout(() => ctrl.abort(), 10);
    const err = await caught(p);
    expect(err).toMatchObject({ code: 'aborted', ui: 'silent', retryable: false });
    expect(calls).toHaveLength(1);
  });
});

describe('error mapping', () => {
  it('422 maps field errors and keeps the server message', async () => {
    const { api } = setup([
      () =>
        problem(422, 'validation_failed', {
          message: { bn: 'দুটি ঘর ঠিক করুন', en: null },
          errors: [
            {
              field: 'text',
              code: 'too_short',
              message: { bn: 'অন্তত ৩ অক্ষর লিখুন', en: null },
            },
            {
              field: 'photo_consent',
              code: 'consent_required',
              message: { bn: 'পাঠানোর আগে সম্মতি নিশ্চিত করুন', en: null },
            },
          ],
        }),
    ]);
    const err = await caught(
      api.post('/me/stories', { body: { district_id: '82', text: 'ছ', photos: ['fil_1'] } }),
    );
    expect(err.ui).toBe('field_errors');
    expect(err.userMessage).toEqual({ bn: 'দুটি ঘর ঠিক করুন', en: null });
    expect(err.fields.map((f) => [f.field, f.code])).toEqual([
      ['text', 'too_short'],
      ['photo_consent', 'consent_required'],
    ]);
  });

  it('falls back to the table message when the problem has none', async () => {
    const { api } = setup([() => problem(403, 'forbidden')]);
    const err = await caught(api.get('/review/items'));
    expect(err.userMessage).toEqual({ bn: 'অনুমতি নেই', en: "You don't have permission" });
  });

  it('an unknown code falls back to the status and is kept as serverCode', async () => {
    const { api } = setup([() => problem(409, 'brand_new_conflict')]);
    const err = await caught(api.patch('/me/prefs', { body: { lang: 'en' } }));
    expect(err).toMatchObject({
      code: 'invalid_state',
      serverCode: 'brand_new_conflict',
      ui: 'toast_refetch',
    });
  });

  it("a proxy's HTML 502 maps by status and is retried", async () => {
    const html = () =>
      new Response('<html>Bad Gateway</html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html', 'X-Request-Id': 'edge-9' },
      });
    const { api, calls } = setup([html]);
    const err = await caught(api.get('/atlas'));
    expect(calls).toHaveLength(3);
    expect(err).toMatchObject({
      code: 'upstream_unavailable',
      serverCode: null,
      requestId: 'edge-9',
    });
  });

  it('a 2xx body that is not JSON is invalid_response', async () => {
    const { api } = setup([
      () =>
        new Response('<html>captive portal</html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
    ]);
    expect((await caught(api.get('/atlas'))).code).toBe('invalid_response');
  });

  it('raw client returns HTTP errors instead of throwing', async () => {
    const { api } = setup([() => problem(404, 'not_found')]);
    const r = await api.raw.GET('/atlas');
    expect(r.response.status).toBe(404);
    expect(r.error).toMatchObject({ code: 'not_found' });
  });
});

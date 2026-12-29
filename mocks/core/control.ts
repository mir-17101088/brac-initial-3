// Control endpoints for demos and tests, outside /api/v1 so they never collide with the
// contract (and a real backend has none of them):
//
//   GET    /__mock                 personas (with curl-ready Authorization values), config
//   GET    /__mock/config          the injection config, in the syntax PUT accepts
//   PUT    /__mock/config          {"delay": "300-1500", "fail": "GET /me=503x2", "fail_rate": 0.1}
//                                  (any subset; replaces only the keys sent)
//   DELETE /__mock/config          injection off
//   POST   /__mock/reset           db back to the fixtures, injection off
//
// No auth, no injection. Syntax: mocks/core/inject.ts.
import { http } from 'msw';
import { authorizationFor, db, PERSONA_IDS, PERSONAS } from '../db/index.ts';
import {
  describeInjectConfig,
  getInjectConfig,
  InjectSyntaxError,
  parseInjectSettings,
  resetInjectConfig,
  setInjectConfig,
} from './inject.ts';

const CONTROL = '*/__mock';

const send = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

const bad = (detail: string) =>
  new Response(
    JSON.stringify({
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
      code: 'bad_request',
      detail,
      request_id: 'mock-control',
    }),
    {
      status: 400,
      headers: { 'Content-Type': 'application/problem+json', 'Cache-Control': 'no-store' },
    },
  );

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Everything `/__mock/reset` does, for the entry points and tests too. */
export function resetMockState(): void {
  db.reset();
  resetInjectConfig();
}

export const controlHandlers = [
  http.get(CONTROL, () =>
    send({
      personas: PERSONA_IDS.map((id) => ({
        id,
        access: PERSONAS[id].access,
        authorization: authorizationFor(id),
      })),
      config: describeInjectConfig(),
      endpoints: [
        'GET /__mock/config',
        'PUT /__mock/config',
        'DELETE /__mock/config',
        'POST /__mock/reset',
      ],
    }),
  ),

  http.get(`${CONTROL}/config`, () => send(describeInjectConfig())),

  http.put(`${CONTROL}/config`, async ({ request }) => {
    let body: unknown;
    try {
      body = JSON.parse(await request.text()) as unknown;
    } catch {
      return bad('Send a JSON object: {"delay", "fail", "fail_rate"}.');
    }
    if (!isRecord(body)) return bad('Send a JSON object: {"delay", "fail", "fail_rate"}.');
    const unknown = Object.keys(body).filter((k) => !['delay', 'fail', 'fail_rate'].includes(k));
    if (unknown.length) return bad(`Unknown key: ${unknown.join(', ')}.`);
    const { delay, fail, fail_rate: failRate } = body;
    if (
      (delay !== undefined && typeof delay !== 'string' && typeof delay !== 'number') ||
      (fail !== undefined && typeof fail !== 'string') ||
      (failRate !== undefined && typeof failRate !== 'number' && typeof failRate !== 'string')
    ) {
      return bad('delay and fail are strings, fail_rate a number 0–1.');
    }
    try {
      setInjectConfig(
        parseInjectSettings({
          ...(delay !== undefined ? { delay: String(delay) } : {}),
          ...(fail !== undefined ? { fail } : {}),
          ...(failRate !== undefined ? { failRate } : {}),
        }),
      );
    } catch (e) {
      if (e instanceof InjectSyntaxError) return bad(e.message);
      throw e;
    }
    return send(describeInjectConfig(getInjectConfig()));
  }),

  http.delete(`${CONTROL}/config`, () => {
    resetInjectConfig();
    return send(describeInjectConfig());
  }),

  http.post(`${CONTROL}/reset`, () => {
    resetMockState();
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  }),
];

import { getResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Schema } from '../../src/api/types.ts';
import { db } from '../db/index.ts';
import { handlers } from '../handlers.ts';

const jar = () =>
  Object.fromEntries(document.cookie.split('; ').map((c) => c.split('='))) as Record<
    string,
    string
  >;
async function call(method: string, path: string, body?: unknown, csrf = true) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = jar()['XSRF-TOKEN'];
  if (csrf && token) headers['X-CSRF-Token'] = token;
  const init = { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) };
  const res = (await getResponse(handlers, new Request(`http://localhost/api/v1${path}`, init)))!;
  const text = await res.text();
  return {
    status: res.status,
    headers: res.headers,
    body: (text ? JSON.parse(text) : null) as never,
  };
}
/** Test values only. */
const PASSWORD = 'only-for-this-test';
const person = (pin: string): Schema<'SignUp'> => ({
  name: 'নমুনা মানুষ',
  pin,
  email: `sample.${pin}@example.org`,
  programme: null,
  posting_district_id: '82',
  posting_upazila_id: null,
  password: PASSWORD,
});
async function join(pin: string) {
  const sent = await call('POST', '/account/sign-up', person(pin));
  const { challenge_id } = sent.body as Schema<'CodeChallenge'>;
  const code = sent.headers.get('X-Demo-Code')!;
  return call('POST', '/account/codes/check', { challenge_id, code });
}
const code = (r: { body: unknown }) => (r.body as Schema<'Problem'>).code;

beforeEach(() => {
  db.reset();
  localStorage.clear();
  for (const name of ['bd_demo_session', 'XSRF-TOKEN'])
    document.cookie = `${name}=; Max-Age=0; Path=/`;
});

describe('own accounts', () => {
  it('sign up, sign out, sign in; wrong details never say which one', async () => {
    expect((await join('900001')).body).toEqual({ state: 'signed_in' });
    expect((await call('GET', '/me')).body).toMatchObject({ user: { pin: '900001' } });
    expect((await call('DELETE', '/account/session')).status).toBe(204);
    expect((await call('GET', '/me')).status).toBe(401);
    const wrong = await call('POST', '/account/session', { login: '900001', password: 'nope' });
    const nobody = await call('POST', '/account/session', { login: '900002', password: 'nope' });
    expect([wrong.status, code(wrong)]).toEqual([422, 'sign_in_failed']);
    expect([nobody.status, code(nobody)]).toEqual([422, 'sign_in_failed']);
    const right = { login: 'Sample.900001@example.org', password: PASSWORD };
    expect((await call('POST', '/account/session', right)).status).toBe(204);
  });

  it('keeps no readable password', async () => {
    await join('900001');
    expect(JSON.stringify({ ...localStorage })).not.toContain(PASSWORD);
    expect(document.cookie).not.toContain(PASSWORD);
  });

  it('a taken PIN, a wrong code, five tries, an account that waits', async () => {
    await join('900001');
    expect(code(await call('POST', '/account/sign-up', person('900001')))).toBe('account_exists');
    const { body } = await call('POST', '/account/sign-up', person('900003'));
    const { challenge_id } = body as Schema<'CodeChallenge'>;
    const tries = [];
    for (let i = 0; i < 5; i++)
      tries.push(code(await call('POST', '/account/codes/check', { challenge_id, code: 'x' })));
    expect(tries).toEqual([...Array<string>(4).fill('code_wrong'), 'code_expired']);
    expect((await join('990001')).body).toEqual({ state: 'waiting' });
  });

  it('locks after five wrong passwords and says for how long', async () => {
    await join('900001');
    let last;
    for (let i = 0; i < 5; i++)
      last = await call('POST', '/account/session', { login: '900001', password: 'nope' });
    expect(last?.body).toMatchObject({ code: 'too_many_tries', retry_after: 60 });
  });

  it('every account has its own visits, and a write needs the CSRF value', async () => {
    const mark = { marked_at: '2026-12-29T10:00:00+06:00' };
    await join('900001');
    expect((await call('PUT', '/me/footprint/82', mark, false)).status).toBe(403);
    expect((await call('PUT', '/me/footprint/82', mark)).status).toBe(200);
    await call('DELETE', '/account/session');
    await join('900002');
    expect((await call('GET', '/me/footprint')).body).toMatchObject({ count: 0 });
  });
});

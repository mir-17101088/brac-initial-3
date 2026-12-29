// Own accounts in the demo (api/paths/account.yaml). The rules are the reference for the back end;
// the waiting time after too many tries is shorter here, a demo should not keep anyone waiting.
import type { Schema } from '../../src/api/types.ts';
import { json, MockProblem, readJson, requirePersona, route } from '../core/kit.ts';
import {
  accountOf,
  accounts,
  cookieOf,
  hashOf,
  keepAccounts,
  newCode,
  profileOf,
  random,
  SESSION_COOKIE,
  sessionCookies,
  type Challenge,
} from '../db/accounts.ts';
import { db, FILES, PERSONAS } from '../db/index.ts';

const MIN = 60_000;
const LOCK = MIN;
const MAX_TRIES = 5;
const say = (field: string, bn: string, en: string) => ({
  field,
  code: 'invalid_value' as const,
  message: { bn, en },
});
const fieldError = (field: string, bn: string, en: string) =>
  new MockProblem(422, 'validation_failed', { errors: [say(field, bn, en)] });
const tooMany = (until: number) =>
  new MockProblem(403, 'too_many_tries', {
    retryAfter: Math.max(1, Math.ceil((until - Date.now()) / 1000)),
  });
const done = (headers: Headers) => new Response(null, { status: 204, headers });
const mask = (email: string) => `${email.slice(0, 1)}•••••${email.slice(email.indexOf('@'))}`;

function challenge(id: string, c: Challenge, status: number, ctx: Parameters<typeof json>[0]) {
  const body: Schema<'CodeChallenge'> = {
    challenge_id: id,
    sent_to: c.sent_to,
    expires_at: new Date(c.expires).toISOString(),
    resend_at: new Date(c.resend).toISOString(),
  };
  // Demo only: no e-mail is sent, so the page shows the code. A real server never does this.
  const known = c.account !== null || c.reset !== null;
  return json(ctx, body, { status, headers: known ? { 'X-Demo-Code': c.code } : {} });
}
function send(
  c: Omit<Challenge, 'code' | 'expires' | 'resend' | 'tries' | 'sent'>,
): [string, Challenge] {
  const id = random();
  const full: Challenge = {
    ...c,
    code: newCode(),
    expires: Date.now() + 10 * MIN,
    resend: Date.now() + MIN,
    tries: 0,
    sent: 1,
  };
  accounts().challenges[id] = full;
  keepAccounts();
  return [id, full];
}
function checked(id: string, code: string): Challenge {
  const c = accounts().challenges[id];
  if (!c || c.expires < Date.now() || c.tries >= MAX_TRIES)
    throw new MockProblem(410, 'code_expired');
  if (c.code !== code || (!c.account && !c.reset)) {
    c.tries++;
    keepAccounts();
    throw c.tries >= MAX_TRIES
      ? new MockProblem(410, 'code_expired')
      : new MockProblem(422, 'code_wrong');
  }
  return c;
}
const samePin = (pin: string) =>
  accounts().accounts.some((a) => a.pin === pin) ||
  Object.values(PERSONAS).some((p) => p.user.pin === pin);
const sameEmail = (email: string) => accounts().accounts.some((a) => a.email === email);

export const handlers = [
  route('get', '/account/options', { auth: 'public' }, async (ctx) => {
    const areas = (await db.doc<Schema<'AdminAreas'>>(FILES.adminAreas))!;
    const body: Schema<'AccountOptions'> = {
      sign_up_open: true,
      needs_approval: false,
      email_domains: [],
      password_min_length: 10,
      programmes: [],
      districts: areas.districts
        .map((d) => ({
          id: d.id,
          name: d.name.bn ?? d.name.en ?? d.id,
          upazilas: areas.upazilas
            .filter((u) => u.district_id === d.id)
            .map((u) => ({ id: u.id, name: u.name.bn ?? u.name.en ?? u.id })),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'bn')),
    };
    return json(ctx, body);
  }),
  route('post', '/account/sign-up', { auth: 'public' }, async (ctx) => {
    const b = (await readJson(ctx)) as Schema<'SignUp'>;
    const email = b.email.trim().toLowerCase();
    if (!db.isDistrict(b.posting_district_id))
      throw fieldError('posting_district_id', 'জেলা বেছে নিন', 'Choose a district');
    if (b.password.length < 10)
      throw fieldError('password', 'অন্তত ১০ অক্ষর লিখুন', 'Write at least 10 characters');
    const taken = samePin(b.pin)
      ? say('pin', 'এই পিনে আগেই অ্যাকাউন্ট আছে', 'There is already an account with this PIN')
      : sameEmail(email)
        ? say(
            'email',
            'এই ইমেইলে আগেই অ্যাকাউন্ট আছে',
            'There is already an account with this e-mail',
          )
        : null;
    if (taken) throw new MockProblem(409, 'account_exists', { errors: [taken] });
    const salt = random();
    const [id, c] = send({
      reset: null,
      sent_to: mask(email),
      account: {
        id: `usr_${random(9)}`,
        name: b.name.trim(),
        pin: b.pin,
        email,
        programme: b.programme,
        posting_district_id: b.posting_district_id,
        posting_upazila_id: b.posting_upazila_id,
        salt,
        hash: await hashOf(b.password, salt),
        // To see the waiting state in the demo: a PIN that starts with 99.
        waiting: b.pin.startsWith('99'),
        deletion_asked_at: null,
      },
    });
    return challenge(id, c, 201, ctx);
  }),
  route('post', '/account/codes', { auth: 'public' }, async (ctx) => {
    const { challenge_id: id } = (await readJson(ctx)) as Schema<'CodeResend'>;
    const c = accounts().challenges[id];
    if (!c) throw new MockProblem(410, 'code_expired');
    if (c.resend > Date.now() || c.sent >= MAX_TRIES) throw tooMany(Math.max(c.resend, Date.now()));
    Object.assign(c, {
      code: newCode(),
      expires: Date.now() + 10 * MIN,
      resend: Date.now() + MIN,
      tries: 0,
      sent: c.sent + 1,
    });
    keepAccounts();
    return challenge(id, c, 200, ctx);
  }),
  route('post', '/account/codes/check', { auth: 'public' }, async (ctx) => {
    const b = (await readJson(ctx)) as Schema<'CodeCheck'>;
    const c = checked(b.challenge_id, b.code);
    if (!c.account) return json(ctx, { state: 'code_ok' });
    if (samePin(c.account.pin) || sameEmail(c.account.email))
      throw new MockProblem(409, 'account_exists');
    accounts().accounts.push(c.account);
    delete accounts().challenges[b.challenge_id];
    keepAccounts();
    if (c.account.waiting) return json(ctx, { state: 'waiting' });
    const res = json(ctx, { state: 'signed_in' });
    sessionCookies(c.account.id).forEach((v, k) => res.headers.append(k, v));
    return res;
  }),
  route('post', '/account/session', { auth: 'public' }, async (ctx) => {
    const b = (await readJson(ctx)) as Schema<'SignIn'>;
    const login = b.login.trim().toLowerCase();
    const tries = (accounts().tries[login] ??= { n: 0, until: 0 });
    if (tries.until > Date.now()) throw tooMany(tries.until);
    const a = accounts().accounts.find((x) => x.pin === login || x.email === login);
    const hash = await hashOf(b.password, a?.salt ?? 'nobody');
    if (!a || a.hash !== hash) {
      tries.n++;
      if (tries.n >= MAX_TRIES) Object.assign(tries, { n: 0, until: Date.now() + LOCK });
      keepAccounts();
      throw tries.until > Date.now()
        ? tooMany(tries.until)
        : new MockProblem(422, 'sign_in_failed');
    }
    delete accounts().tries[login];
    if (a.waiting) throw new MockProblem(403, 'account_waiting');
    return done(sessionCookies(a.id));
  }),
  route('delete', '/account/session', { auth: 'public' }, (ctx) => {
    delete accounts().sessions[cookieOf(ctx.request, SESSION_COOKIE) ?? ''];
    return done(sessionCookies(null));
  }),
  route('post', '/account/password-reset', { auth: 'public' }, async (ctx) => {
    const email = ((await readJson(ctx)) as Schema<'PasswordForgotten'>).email.trim().toLowerCase();
    const a = accounts().accounts.find((x) => x.email === email);
    const [id, c] = send({ account: null, reset: a?.id ?? null, sent_to: mask(email) });
    return challenge(id, c, 201, ctx);
  }),
  route('post', '/account/password-reset/finish', { auth: 'public' }, async (ctx) => {
    const b = (await readJson(ctx)) as Schema<'PasswordReset'>;
    const c = checked(b.challenge_id, b.code);
    if (b.password.length < 10)
      throw fieldError('password', 'অন্তত ১০ অক্ষর লিখুন', 'Write at least 10 characters');
    const a = accounts().accounts.find((x) => x.id === c.reset);
    if (!a) throw new MockProblem(410, 'code_expired');
    a.salt = random();
    a.hash = await hashOf(b.password, a.salt);
    delete accounts().challenges[b.challenge_id];
    for (const [s, id] of Object.entries(accounts().sessions))
      if (id === a.id) delete accounts().sessions[s];
    keepAccounts();
    if (a.waiting) throw new MockProblem(403, 'account_waiting');
    return done(sessionCookies(a.id));
  }),
  route('put', '/account/password', { auth: 'session' }, async (ctx) => {
    const b = (await readJson(ctx)) as Schema<'PasswordChange'>;
    const a = accountOf(ctx.request);
    if (!a) throw new MockProblem(403, 'forbidden');
    if (a.hash !== (await hashOf(b.current_password, a.salt)))
      throw fieldError(
        'current_password',
        'এখনকার পাসওয়ার্ড মেলেনি',
        'That is not the present password',
      );
    if (b.new_password.length < 10)
      throw fieldError('new_password', 'অন্তত ১০ অক্ষর লিখুন', 'Write at least 10 characters');
    a.salt = random();
    a.hash = await hashOf(b.new_password, a.salt);
    keepAccounts();
    return new Response(null, { status: 204 });
  }),
  route('get', '/account/profile', { auth: 'session' }, (ctx) =>
    json(ctx, profileOf(requirePersona(ctx), accountOf(ctx.request)), { etag: false }),
  ),
  route('patch', '/account/profile', { auth: 'session' }, async (ctx) => {
    const b = (await readJson(ctx)) as Schema<'AccountProfileUpdate'>;
    const a = accountOf(ctx.request);
    if (!a) throw new MockProblem(403, 'forbidden');
    if (b.programme !== undefined) a.programme = b.programme;
    if (b.posting_district_id !== undefined) {
      a.posting_district_id = b.posting_district_id;
      a.posting_upazila_id = b.posting_upazila_id ?? null;
    }
    keepAccounts();
    const p = requirePersona(ctx);
    const user = { ...p.user, programme: a.programme, posting_district_id: a.posting_district_id };
    return json(ctx, profileOf({ ...p, user }, a));
  }),
  route('post', '/account/deletion', { auth: 'session' }, (ctx) => {
    const a = accountOf(ctx.request);
    if (!a) throw new MockProblem(403, 'forbidden');
    a.deletion_asked_at ??= new Date().toISOString();
    keepAccounts();
    return json(ctx, { deletion_asked_at: a.deletion_asked_at }, { status: 202 });
  }),
  route('delete', '/account/deletion', { auth: 'session' }, (ctx) => {
    const a = accountOf(ctx.request);
    if (a) a.deletion_asked_at = null;
    keepAccounts();
    return new Response(null, { status: 204 });
  }),
];

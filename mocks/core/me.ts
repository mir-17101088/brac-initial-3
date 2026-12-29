// GET /me and PATCH /me/prefs (api/paths/me.yaml). The persona comes from the mock bearer
// token; a no-access account gets 403 account_not_permitted (kit auth "session").
import type { Me, PrefsUpdate } from '../../src/api/types.ts';
import { db } from '../db/index.ts';
import { json, MockProblem, readJson, requirePersona, route } from './kit.ts';

const ENUMS = {
  lang: ['bn', 'en'],
  theme: ['system', 'light', 'dark'],
  footprint_visibility: ['private', 'supervisor', 'leaderboard'],
} as const;
const BOOLEANS = ['data_saver', 'email_notifications'] as const;
const KEYS: readonly string[] = [...Object.keys(ENUMS), ...BOOLEANS];

// The one field error this endpoint has.
const INVALID_VALUE = {
  bn: 'এই মানটি নেওয়া যায় না',
  en: 'This value is not accepted',
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * PrefsUpdate: an object with at least one known key (else 400 bad_request, as a malformed
 * request); each value checked against its enum or boolean (else 422 validation_failed with
 * one `invalid_value` error per field).
 */
export function parsePrefsUpdate(body: unknown): PrefsUpdate {
  if (!isRecord(body)) throw new MockProblem(400, 'bad_request', { detail: 'Send a JSON object.' });
  const keys = Object.keys(body);
  if (keys.length === 0) {
    throw new MockProblem(400, 'bad_request', { detail: 'Send at least one preference.' });
  }
  const unknown = keys.filter((k) => !KEYS.includes(k));
  if (unknown.length) {
    throw new MockProblem(400, 'bad_request', {
      detail: `Unknown preference: ${unknown.join(', ')}.`,
    });
  }
  const errors = keys
    .filter((k) => {
      const v = body[k];
      if (k in ENUMS) return !(ENUMS[k as keyof typeof ENUMS] as readonly unknown[]).includes(v);
      return typeof v !== 'boolean';
    })
    .map((field) => ({ field, code: 'invalid_value' as const, message: INVALID_VALUE }));
  if (errors.length) throw new MockProblem(422, 'validation_failed', { errors });
  return body;
}

export const meHandlers = [
  route('get', '/me', { auth: 'session' }, (ctx) => {
    const persona = requirePersona(ctx);
    const me: Me = {
      user: persona.user,
      capabilities: [...persona.capabilities],
      prefs: db.prefs(persona.id),
    };
    return json(ctx, me);
  }),

  route('patch', '/me/prefs', { auth: 'session' }, async (ctx) => {
    const persona = requirePersona(ctx);
    const update = parsePrefsUpdate(await readJson(ctx));
    return json(ctx, db.updatePrefs(persona.id, update));
  }),
];

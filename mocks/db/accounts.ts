// Sample accounts of the demo (api/paths/account.yaml). They stay in this browser: a salted PBKDF2
// hash made with Web Crypto, never the password. Without Web Crypto (a plain http address on the
// local network) nothing is written, the accounts live until the page is reloaded.
import type { Schema } from '../../src/api/types.ts';
import { db } from './index.ts';
import { adoptGuest } from './mine.ts';
import { DEFAULT_PREFS, STAFF_CAPS, type Persona } from './personas.ts';

export interface Account {
  id: string;
  name: string;
  pin: string;
  email: string;
  programme: string | null;
  posting_district_id: string;
  posting_upazila_id: string | null;
  salt: string;
  hash: string;
  waiting: boolean;
  deletion_asked_at: string | null;
}
export interface Challenge {
  /** The finished account of a sign-up, or the id of the account whose password was forgotten. */
  account: Account | null;
  reset: string | null;
  sent_to: string;
  code: string;
  expires: number;
  resend: number;
  tries: number;
  sent: number;
}
interface Store {
  accounts: Account[];
  sessions: Record<string, string>;
  challenges: Record<string, Challenge>;
  tries: Record<string, { n: number; until: number }>;
}
const KEY = 'bd.demo.accounts';
export const SESSION_COOKIE = 'bd_demo_session';
export const CSRF_COOKIE = 'XSRF-TOKEN';
const subtle = (): SubtleCrypto | undefined => globalThis.crypto?.subtle;
const disk = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' || !subtle() ? null : localStorage;
  } catch {
    return null;
  }
};
export const accounts = () =>
  db.collection<Store>('accounts', () => {
    const empty: Store = { accounts: [], sessions: {}, challenges: {}, tries: {} };
    try {
      return { ...empty, ...(JSON.parse(disk()?.getItem(KEY) ?? '{}') as Partial<Store>) };
    } catch {
      return empty;
    }
  });
export const keepAccounts = () => {
  try {
    disk()?.setItem(KEY, JSON.stringify(accounts()));
  } catch {
    // Private mode or a full disk: the demo forgets on reload.
  }
};
export const random = (bytes = 18) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
export const newCode = () =>
  String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, '0');

export async function hashOf(password: string, salt: string): Promise<string> {
  const s = subtle();
  // Memory only (see disk()): a plain checksum is enough to compare within this page.
  if (!s) {
    let h = 0x811c9dc5;
    for (const c of salt + password) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0;
    return h.toString(16);
  }
  const text = new TextEncoder();
  const key = await s.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await s.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(salt), iterations: 120_000 },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** An account as the caller of a request. */
export const personaOf = (a: Account): Persona => ({
  id: a.id,
  access: true,
  user: {
    id: a.id,
    name: a.name,
    pin: a.pin,
    designation: null,
    programme: a.programme,
    email: a.email,
    posting_district_id: a.posting_district_id,
  },
  capabilities: STAFF_CAPS,
  prefs: DEFAULT_PREFS,
});
/** Somebody looking around without an account (VITE_GUEST=1): reads and plays, nothing else. */
export const GUEST: Persona = {
  id: 'guest',
  access: true,
  user: {
    id: 'guest',
    name: 'অতিথি',
    pin: '0',
    designation: null,
    programme: null,
    email: null,
    posting_district_id: null,
  },
  capabilities: ['content.read'],
  prefs: DEFAULT_PREFS,
};

/** Cookies of a request: the header on the HTTP server, `document.cookie` inside the page. */
export function cookieOf(request: Request, name: string): string | null {
  const all =
    typeof document === 'undefined' ? (request.headers.get('Cookie') ?? '') : document.cookie;
  const hit = all.split(';').find((c) => c.trim().startsWith(`${name}=`));
  return hit ? hit.trim().slice(name.length + 1) || null : null;
}
export function accountOf(request: Request): Account | null {
  const id = accounts().sessions[cookieOf(request, SESSION_COOKIE) ?? ''];
  return accounts().accounts.find((a) => a.id === id) ?? null;
}
/** Starts (or with null ends) the session of this browser. Returns headers for the HTTP server. */
export function sessionCookies(accountId: string | null): Headers {
  const id = accountId ? random() : '';
  if (accountId) {
    accounts().sessions[id] = accountId;
    adoptGuest(accountId);
  }
  keepAccounts();
  const headers = new Headers();
  for (const line of [`${SESSION_COOKIE}=${id}`, `${CSRF_COOKIE}=${accountId ? random() : ''}`]) {
    const cookie = `${line}; Path=/; SameSite=Lax; Max-Age=${accountId ? 2_592_000 : 0}`;
    if (typeof document === 'undefined') headers.append('Set-Cookie', cookie);
    else document.cookie = cookie;
  }
  return headers;
}
export const profileOf = (p: Persona, a: Account | null): Schema<'AccountProfile'> => ({
  name: p.user.name,
  pin: p.user.pin,
  email: p.user.email,
  programme: p.user.programme,
  posting_district_id: p.user.posting_district_id,
  posting_upazila_id: a?.posting_upazila_id ?? null,
  editable: a ? ['programme', 'posting'] : [],
  has_password: !!a,
  deletion_asked_at: a?.deletion_asked_at ?? null,
});

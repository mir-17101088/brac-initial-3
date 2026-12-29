// What somebody without an account wanted to do (mark a visit, send a text), kept in this tab while they
// get one. Single sign-on and a new account load the page again, and what the sheet had in memory is
// gone by then. Only what to do and its data, for half an hour; never a file, never a password.
import type { ApiClient } from '../api/client.ts';
import { uuidv4 } from '../api/uuid.ts';
import { readItem, removeItem, writeItem } from './storage.ts';

type Fields = Readonly<Record<string, unknown>>;

export interface HeldRequest {
  method: 'post' | 'put';
  /** The path as the client takes it, "/me/footprint/{district_id}". */
  path: string;
  init: { params?: { path?: Fields; header?: Fields }; body?: Fields };
}
export interface Held {
  /** Null: it has files, which can't be kept here. The page has the draft, the person sends again. */
  request: HeldRequest | null;
}

const KEY = 'bd.auth.held';
export const HELD_MS = 30 * 60_000;

/** The writes that may wait. Whoever adds one makes sure that nothing secret is in it. */
const MAY_WAIT: ReadonlySet<string> = new Set([
  'put /me/footprint/{district_id}',
  'post /me/stories',
  'post /me/corrections',
  'put /game/board',
]);

const isFields = (v: unknown): v is Fields =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const fieldsOf = (v: unknown): Fields => (isFields(v) ? v : {});

/** A call in the form in which it can wait, or null: it has files, or it is not on the list. */
export function toHeld(method: string, path: string, init: unknown): HeldRequest | null {
  if ((method !== 'post' && method !== 'put') || !MAY_WAIT.has(`${method} ${path}`)) return null;
  const { params, body } = fieldsOf(init);
  if (fieldsOf(body).photos || fieldsOf(body).file_id) return null;
  const { path: ids, header } = fieldsOf(params);
  // One key, however often it is sent: the server recognises it and keeps one entry.
  const key = fieldsOf(header)['Idempotency-Key'] ?? uuidv4();
  return {
    method,
    path,
    init: {
      params: {
        ...(isFields(ids) ? { path: ids } : {}),
        ...(method === 'post' ? { header: { 'Idempotency-Key': key } } : {}),
      },
      ...(isFields(body) ? { body } : {}),
    },
  };
}

export const keepHeld = (request: HeldRequest | null): void =>
  writeItem('session', KEY, JSON.stringify({ at: Date.now(), request }));
export const dropHeld = (): void => removeItem('session', KEY);

/** What waits in this tab. Too old, or not what keepHeld() wrote: it goes. */
export function readHeld(): Held | null {
  try {
    const { at, request } = fieldsOf(JSON.parse(readItem('session', KEY) ?? 'null'));
    const age = typeof at === 'number' ? Date.now() - at : -1;
    if (age >= 0 && age < HELD_MS) {
      if (request === null) return { request };
      const { method, path, init } = fieldsOf(request);
      const held = toHeld(String(method), String(path), init);
      if (held) return { request: held };
    }
  } catch {
    // Not JSON: as if nothing were there.
  }
  dropHeld();
  return null;
}

export const sendHeld = (api: ApiClient, { method, path, init }: HeldRequest): Promise<unknown> =>
  (api[method] as unknown as (path: string, init: unknown) => Promise<unknown>)(path, init);

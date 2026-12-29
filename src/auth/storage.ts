// Small storage helpers for auth. Every access is wrapped: storage can throw (private mode,
// blocked site data) and auth must still work for the tab, just without persistence.
import type { ReturnState } from './types.ts';

type StorageKind = 'session' | 'local';

function store(kind: StorageKind): Storage | null {
  try {
    return kind === 'session' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

export function readItem(kind: StorageKind, key: string): string | null {
  try {
    return store(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeItem(kind: StorageKind, key: string, value: string): void {
  try {
    store(kind)?.setItem(key, value);
  } catch {
    // Quota or blocked storage: the session simply won't survive a reload.
  }
}

export function removeItem(kind: StorageKind, key: string): void {
  try {
    store(kind)?.removeItem(key);
  } catch {
    // ignore
  }
}

/** The safe sessionStorage for oidc-client-ts, or null to fall back to its in-memory store. */
export function sessionStore(): Storage | null {
  return store('session');
}

// ---- Return state -----------------------------------------------------------------------------

/** Only same-origin absolute paths; anything else becomes "/" (no open redirect). */
export function safePath(path: unknown): string {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return '/';
  for (let i = 0; i < path.length; i++) {
    const c = path.charCodeAt(i);
    if (c < 0x20 || c === 0x5c) return '/'; // control characters or a backslash
  }
  return path;
}

/** Validates an untrusted value (from storage or the OIDC state) as a ReturnState. */
export function toReturnState(value: unknown): ReturnState | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const v = value as Record<string, unknown>;
  if (typeof v.path !== 'string') return undefined;
  const out: ReturnState = {
    path: safePath(v.path),
    scrollY: typeof v.scrollY === 'number' && v.scrollY >= 0 ? Math.round(v.scrollY) : 0,
  };
  if (typeof v.sheet === 'string' && v.sheet) out.sheet = v.sheet.slice(0, 64);
  if (typeof v.draftId === 'string' && v.draftId) out.draftId = v.draftId.slice(0, 64);
  return out;
}

const RETURN_KEY = 'bd.auth.return';

/** Cookie and mock adapters keep the return state here (OIDC keeps it in the OIDC state). */
export function saveReturnState(rs: ReturnState | undefined): void {
  if (rs) writeItem('session', RETURN_KEY, JSON.stringify(rs));
  else removeItem('session', RETURN_KEY);
}

export function takeReturnState(): ReturnState | undefined {
  const raw = readItem('session', RETURN_KEY);
  removeItem('session', RETURN_KEY);
  if (!raw) return undefined;
  try {
    return toReturnState(JSON.parse(raw));
  } catch {
    return undefined;
  }
}

// ---- Last subject (shared-device purge, §4 step 6) ----------------------------------------------

const SUB_KEY = 'bd.auth.sub';

/** FNV-1a: the device keeps only a fingerprint of the last subject, not the id itself. */
export function subFingerprint(sub: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < sub.length; i++) {
    h ^= sub.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/**
 * Records `sub` as the device's last user. Returns true when a DIFFERENT user had signed in
 * before (the caller then wipes caches, outbox and drafts).
 */
export function recordSubject(sub: string): boolean {
  const next = subFingerprint(sub);
  const prev = readItem('local', SUB_KEY);
  writeItem('local', SUB_KEY, next);
  return prev !== null && prev !== next;
}

export function forgetSubject(): void {
  removeItem('local', SUB_KEY);
}

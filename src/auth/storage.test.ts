import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  forgetSubject,
  readItem,
  recordSubject,
  removeItem,
  safePath,
  saveReturnState,
  sessionStore,
  subFingerprint,
  takeReturnState,
  toReturnState,
  writeItem,
} from './storage.ts';
import { memoryStorage } from './test-utils.ts';

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('safe storage access', () => {
  it('reads, writes and removes in session and local storage', () => {
    writeItem('session', 'k', 'v1');
    writeItem('local', 'k', 'v2');
    expect(readItem('session', 'k')).toBe('v1');
    expect(readItem('local', 'k')).toBe('v2');
    removeItem('session', 'k');
    expect(readItem('session', 'k')).toBeNull();
    expect(readItem('local', 'k')).toBe('v2');
  });

  it('never throws when storage is blocked', () => {
    const blocked = memoryStorage({ throws: true });
    vi.spyOn(window, 'sessionStorage', 'get').mockReturnValue(blocked);
    vi.spyOn(window, 'localStorage', 'get').mockReturnValue(blocked);
    expect(() => writeItem('session', 'k', 'v')).not.toThrow();
    expect(readItem('session', 'k')).toBeNull();
    expect(() => removeItem('local', 'k')).not.toThrow();
    expect(recordSubject('user-1')).toBe(false);
  });

  it('never throws when the storage getter itself throws (blocked site data)', () => {
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(sessionStore()).toBeNull();
    expect(readItem('session', 'k')).toBeNull();
    expect(() => writeItem('session', 'k', 'v')).not.toThrow();
    expect(takeReturnState()).toBeUndefined();
  });

  it('sessionStore() is sessionStorage, never localStorage', () => {
    expect(sessionStore()).toBe(window.sessionStorage);
  });
});

describe('safePath (open-redirect guard)', () => {
  it.each([
    '/',
    '/district/rajbari',
    '/district/rajbari?tab=branches#offices',
    '/search?q=%2F%2Fevil.com',
    '/a/b//c',
  ])('keeps the same-origin path %s', (p) => {
    expect(safePath(p)).toBe(p);
  });

  it.each([
    ['protocol-relative', '//evil.com'],
    ['protocol-relative with path', '//evil.com/district/rajbari'],
    ['absolute URL', 'https://evil.com/'],
    ['javascript: URL', 'javascript:alert(1)'],
    ['data: URL', 'data:text/html,<script>alert(1)</script>'],
    ['backslash (browsers read it as /)', '/\\evil.com'],
    ['leading backslash', '\\\\evil.com'],
    ['tab (stripped by the URL parser into //)', '/\t/evil.com'],
    ['newline', '/\n/evil.com'],
    ['carriage return', '/\r/evil.com'],
    ['NUL', '/\u0000/evil.com'],
    ['relative path', 'district/rajbari'],
    ['empty string', ''],
  ])('rejects %s', (_label, p) => {
    expect(safePath(p)).toBe('/');
  });

  it.each([undefined, null, 42, {}, ['/a']])('rejects the non-string %j', (v) => {
    expect(safePath(v)).toBe('/');
  });
});

describe('toReturnState', () => {
  it('validates and normalises an untrusted value', () => {
    expect(
      toReturnState({
        path: '/district/rajbari',
        scrollY: 412.6,
        sheet: 'contribute',
        draftId: 'd1',
      }),
    ).toEqual({ path: '/district/rajbari', scrollY: 413, sheet: 'contribute', draftId: 'd1' });
  });

  it('turns an unsafe path into "/"', () => {
    expect(toReturnState({ path: '//evil.com', scrollY: 0 })).toEqual({ path: '/', scrollY: 0 });
  });

  it('drops bad scroll values and empty or non-string extras, and caps their length', () => {
    const long = 'x'.repeat(200);
    expect(
      toReturnState({ path: '/', scrollY: -5, sheet: '', draftId: 7, extra: 'ignored' }),
    ).toEqual({ path: '/', scrollY: 0 });
    expect(toReturnState({ path: '/', scrollY: Number.NaN })).toEqual({ path: '/', scrollY: 0 });
    expect(toReturnState({ path: '/', scrollY: '10', sheet: long })).toEqual({
      path: '/',
      scrollY: 0,
      sheet: 'x'.repeat(64),
    });
  });

  it.each([null, undefined, 'str', 1, {}, { path: 1 }, { scrollY: 3 }])(
    'returns undefined for %j',
    (v) => {
      expect(toReturnState(v)).toBeUndefined();
    },
  );
});

describe('return state in sessionStorage', () => {
  it('is taken once', () => {
    saveReturnState({ path: '/district/rajbari', scrollY: 120, draftId: 'd-9' });
    expect(takeReturnState()).toEqual({ path: '/district/rajbari', scrollY: 120, draftId: 'd-9' });
    expect(takeReturnState()).toBeUndefined();
  });

  it('saving undefined clears it', () => {
    saveReturnState({ path: '/a', scrollY: 0 });
    saveReturnState(undefined);
    expect(takeReturnState()).toBeUndefined();
  });

  it('a tampered value is sanitised, and garbage is dropped', () => {
    sessionStorage.setItem('bd.auth.return', JSON.stringify({ path: '//evil.com', scrollY: 9 }));
    expect(takeReturnState()).toEqual({ path: '/', scrollY: 9 });
    sessionStorage.setItem('bd.auth.return', '{not json');
    expect(takeReturnState()).toBeUndefined();
    expect(sessionStorage.getItem('bd.auth.return')).toBeNull();
  });

  it('never lands in localStorage', () => {
    saveReturnState({ path: '/a', scrollY: 0 });
    expect(localStorage.length).toBe(0);
  });
});

describe('last subject (shared-device purge)', () => {
  it('stores only a fingerprint, not the subject id', () => {
    recordSubject('employee-100245@brac.net');
    const stored = localStorage.getItem('bd.auth.sub');
    expect(stored).toBe(subFingerprint('employee-100245@brac.net'));
    expect(stored).not.toContain('100245');
  });

  it('fingerprints are stable and differ between users', () => {
    expect(subFingerprint('a')).toBe(subFingerprint('a'));
    expect(subFingerprint('a')).not.toBe(subFingerprint('b'));
    expect(subFingerprint('')).toMatch(/^[0-9a-z]+$/);
  });

  it('reports a change only when a different user had signed in before', () => {
    expect(recordSubject('user-1')).toBe(false); // first user on this device
    expect(recordSubject('user-1')).toBe(false); // same user again
    expect(recordSubject('user-2')).toBe(true); // a different user
    expect(recordSubject('user-2')).toBe(false);
  });

  it('forgetSubject() means the next sign-in is not a user change', () => {
    recordSubject('user-1');
    forgetSubject();
    expect(localStorage.getItem('bd.auth.sub')).toBeNull();
    expect(recordSubject('user-2')).toBe(false);
  });
});

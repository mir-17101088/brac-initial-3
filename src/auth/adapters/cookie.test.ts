import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authConfig } from '../config.ts';
import { saveReturnState } from '../storage.ts';
import { fakeBrowser } from '../test-utils.ts';
import { browser, currentPath, readCookie } from './browser.ts';
import { createCookieAdapter } from './cookie.ts';

const CFG = authConfig({ VITE_AUTH_ADAPTER: 'cookie' }, 'https://app.test');

function setup(path = '/', cookies = '', cfg = CFG) {
  const b = fakeBrowser(path);
  b.cookies = cookies;
  return { b, adapter: createCookieAdapter(cfg, b) };
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

describe('cookie (BFF) adapter', () => {
  it('sends cookies and never holds a token', async () => {
    const { adapter } = setup('/', 'XSRF-TOKEN=c1');
    expect(adapter.kind).toBe('cookie');
    expect(adapter.credentials).toBe('include');
    expect(await adapter.getAccessToken()).toBeNull();
  });

  it('init: no CSRF cookie means no session', async () => {
    const { adapter } = setup('/', 'other=1');
    expect(await adapter.init()).toBeNull();
  });

  it('init: the CSRF cookie is the local sign of a session (sub and expiry unknown)', async () => {
    const { adapter } = setup('/district/rajbari', 'XSRF-TOKEN=c1');
    expect(await adapter.init()).toEqual({ sub: null, expiresAt: null });
  });

  it('init on /auth/callback: hands over the return state once', async () => {
    saveReturnState({ path: '/district/rajbari', scrollY: 50, sheet: 'contribute' });
    const { adapter } = setup('/auth/callback', 'XSRF-TOKEN=c1');
    expect(await adapter.init()).toEqual({
      sub: null,
      expiresAt: null,
      returnTo: { path: '/district/rajbari', scrollY: 50, sheet: 'contribute' },
    });
    expect(await adapter.init()).toEqual({ sub: null, expiresAt: null });
  });

  it('init on another path leaves the return state for the callback', async () => {
    saveReturnState({ path: '/a', scrollY: 0 });
    const { adapter } = setup('/district/rajbari', 'XSRF-TOKEN=c1');
    expect((await adapter.init())?.returnTo).toBeUndefined();
    expect(sessionStorage.getItem('bd.auth.return')).not.toBeNull();
  });

  it('init on /auth/callback with a tampered return path: "/"', async () => {
    sessionStorage.setItem('bd.auth.return', JSON.stringify({ path: '//evil.com', scrollY: 0 }));
    const { adapter } = setup('/auth/callback', 'XSRF-TOKEN=c1');
    expect((await adapter.init())?.returnTo).toEqual({ path: '/', scrollY: 0 });
  });

  it('login: saves the return state and goes to the BFF with a fixed return_to', async () => {
    const { adapter, b } = setup('/district/rajbari?tab=offices');
    await adapter.login({ returnTo: { path: '/district/rajbari', scrollY: 200, draftId: 'd1' } });
    expect(b.assigned).toEqual(['/auth/login?return_to=%2Fauth%2Fcallback']);
    expect(JSON.parse(sessionStorage.getItem('bd.auth.return') ?? 'null')).toEqual({
      path: '/district/rajbari',
      scrollY: 200,
      draftId: 'd1',
    });
  });

  it('login without a return state: the current path and query', async () => {
    const { adapter } = setup('/district/rajbari?tab=offices');
    await adapter.login();
    expect(JSON.parse(sessionStorage.getItem('bd.auth.return') ?? 'null')).toEqual({
      path: '/district/rajbari?tab=offices',
      scrollY: 0,
    });
  });

  it('logout: a form POST to /auth/logout carrying the CSRF token', async () => {
    const { adapter, b } = setup('/', 'a=1; XSRF-TOKEN=tok%2F1; b=2');
    await adapter.logout();
    expect(b.posted).toEqual([{ action: '/auth/logout', fields: { csrf_token: 'tok/1' } }]);
    expect(b.assigned).toEqual([]);
  });

  it('logout without a CSRF cookie still posts (the BFF rejects or clears it)', async () => {
    const { adapter, b } = setup('/', '');
    await adapter.logout();
    expect(b.posted).toEqual([{ action: '/auth/logout', fields: { csrf_token: '' } }]);
  });

  it('getCsrfToken reads the cookie fresh each time', () => {
    const { adapter, b } = setup('/', 'XSRF-TOKEN=one');
    expect(adapter.getCsrfToken?.()).toBe('one');
    b.cookies = 'XSRF-TOKEN=two';
    expect(adapter.getCsrfToken?.()).toBe('two');
    b.cookies = '';
    expect(adapter.getCsrfToken?.()).toBeNull();
  });

  it('VITE_AUTH_CSRF_COOKIE names the cookie', async () => {
    const cfg = authConfig({ VITE_AUTH_CSRF_COOKIE: 'bd_csrf' }, 'https://app.test');
    const { adapter } = setup('/', 'XSRF-TOKEN=wrong; bd_csrf=right', cfg);
    expect(adapter.getCsrfToken?.()).toBe('right');
    expect(await adapter.init()).not.toBeNull();
  });

  it('renew is null (the BFF refreshes on its side) and nothing local to clear', async () => {
    const { adapter } = setup('/', 'XSRF-TOKEN=c1');
    expect(await adapter.renew()).toBeNull();
    await expect(adapter.clearLocal()).resolves.toBeUndefined();
    const off = adapter.onSessionExpired(() => undefined);
    expect(() => off()).not.toThrow();
  });
});

describe('readCookie', () => {
  it('finds the exact name only', () => {
    expect(readCookie('XXSRF-TOKEN=no; XSRF-TOKEN-OLD=no; XSRF-TOKEN=yes', 'XSRF-TOKEN')).toBe(
      'yes',
    );
    expect(readCookie('XSRF-TOKEN=a', 'xsrf-token')).toBeNull();
  });

  it('trims, decodes and keeps "=" inside the value', () => {
    expect(readCookie('  XSRF-TOKEN = a%3Db==  ', 'XSRF-TOKEN')).toBe('a=b==');
  });

  it('keeps a value that is not valid percent-encoding as it is', () => {
    expect(readCookie('XSRF-TOKEN=100%', 'XSRF-TOKEN')).toBe('100%');
  });

  it('empty or missing is null', () => {
    expect(readCookie('', 'XSRF-TOKEN')).toBeNull();
    expect(readCookie('XSRF-TOKEN=', 'XSRF-TOKEN')).toBeNull();
    expect(readCookie('XSRF-TOKEN', 'XSRF-TOKEN')).toBeNull();
  });
});

describe('browser deps', () => {
  it('currentPath is path plus query, no hash', () => {
    const b = fakeBrowser('/district/rajbari?tab=offices#map');
    expect(currentPath(b)).toBe('/district/rajbari?tab=offices');
  });

  it('setTimer clamps to the 32-bit limit and cancels', () => {
    vi.useFakeTimers();
    try {
      const set = vi.spyOn(window, 'setTimeout');
      const cb = vi.fn();
      const cancel = browser.setTimer(cb, 2 ** 40);
      expect(set).toHaveBeenLastCalledWith(cb, 2 ** 31 - 1);
      cancel();
      vi.advanceTimersByTime(2 ** 31);
      expect(cb).not.toHaveBeenCalled();

      browser.setTimer(cb, -5);
      expect(set).toHaveBeenLastCalledWith(cb, 0);
      vi.advanceTimersByTime(0);
      expect(cb).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('postForm builds a hidden POST form and submits it', () => {
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function (
      this: HTMLFormElement,
    ) {
      expect(this.method).toBe('post');
      expect(this.getAttribute('action')).toBe('/auth/logout');
      expect(this.hidden).toBe(true);
      const input = this.querySelector('input');
      expect(input?.type).toBe('hidden');
      expect(input?.name).toBe('csrf_token');
      expect(input?.value).toBe('t"<1>');
    });
    browser.postForm('/auth/logout', { csrf_token: 't"<1>' });
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('reads document.cookie and the clock', () => {
    document.cookie = 'probe=1';
    expect(browser.cookie()).toContain('probe=1');
    expect(Math.abs(browser.now() - Date.now())).toBeLessThan(1000);
    expect(browser.location().pathname).toBe(window.location.pathname);
  });
});

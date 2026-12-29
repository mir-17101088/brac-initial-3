import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { ApiClient } from '../api/client.ts';
import { ApiError } from '../api/errors.ts';
import type { Prefs, PrefsUpdate } from '../api/types.ts';
import { getLang, setLang } from '../i18n/index.ts';
import { getDataSaver, getThemePref, setDataSaver, setTheme } from '../lib/prefs/index.ts';
import { resetDataSaverForTests } from '../lib/prefs/lite.ts';
import { resetThemeForTests } from '../lib/prefs/theme.ts';
import { createPrefsSync, PENDING_PREFS_KEY, type PrefsSync } from './prefs-sync.ts';

const SERVER: Prefs = {
  lang: 'bn',
  theme: 'system',
  data_saver: false,
  footprint_visibility: 'private',
  email_notifications: true,
};

type Patch = (path: string, init: { body: PrefsUpdate }) => Promise<Prefs>;

function fakeApi(impl?: Patch) {
  let prefs: Prefs = { ...SERVER };
  const patch = vi.fn<Patch>(
    impl ??
      ((_p, { body }) => {
        prefs = { ...prefs, ...body };
        return Promise.resolve(prefs);
      }),
  );
  return { api: { patch } as unknown as ApiClient, patch };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
let sync: PrefsSync | null = null;

beforeEach(async () => {
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  resetThemeForTests();
  resetDataSaverForTests();
  await setLang('bn');
});

afterEach(() => {
  sync?.stop();
  sync = null;
  vi.unstubAllGlobals();
});

describe('prefs sync', () => {
  test('local changes before /me queue (persisted) and are sent once /me loads', async () => {
    const { api, patch } = fakeApi();
    const onSynced = vi.fn();
    sync = createPrefsSync({ api, onSynced });
    setTheme('light');
    await flush();
    expect(patch).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem(PENDING_PREFS_KEY) ?? '{}')).toEqual({ theme: 'light' });

    sync.setServer(SERVER);
    await flush();
    // The queued local choice beats the account's value.
    expect(getThemePref()).toBe('light');
    expect(patch).toHaveBeenCalledWith('/me/prefs', { body: { theme: 'light' } });
    expect(localStorage.getItem(PENDING_PREFS_KEY)).toBeNull();
    expect(onSynced).toHaveBeenCalledWith(expect.objectContaining({ theme: 'light' }));
  });

  test('a new account has "system": nobody chose it, so the app keeps its own default', async () => {
    const { api, patch } = fakeApi();
    sync = createPrefsSync({ api });
    sync.setServer(SERVER);
    await flush();
    expect(getThemePref()).toBe('dark');
    expect(patch).not.toHaveBeenCalled();
  });

  test('without a local change, the account wins and nothing is sent', async () => {
    const { api, patch } = fakeApi();
    sync = createPrefsSync({ api });
    sync.setServer({ ...SERVER, theme: 'dark', data_saver: true, lang: 'en' });
    await flush();
    expect(getThemePref()).toBe('dark');
    expect(getDataSaver()).toBe(true);
    expect(getLang()).toBe('en');
    expect(patch).not.toHaveBeenCalled();
  });

  test('a change after /me is PATCHed at once; a change back to the server value cancels', async () => {
    const { api, patch } = fakeApi(() => new Promise(() => undefined));
    sync = createPrefsSync({ api });
    sync.setServer(SERVER);
    setDataSaver(true);
    await flush();
    expect(patch).toHaveBeenCalledWith('/me/prefs', { body: { data_saver: true } });
    setDataSaver(false);
    expect(localStorage.getItem(PENDING_PREFS_KEY)).toBeNull();
  });

  test('offline keeps the queue; `online` sends it', async () => {
    let fail = true;
    const { api, patch } = fakeApi((_p, { body }) =>
      fail
        ? Promise.reject(new ApiError({ status: 0, code: 'network_error' }))
        : Promise.resolve({ ...SERVER, ...body }),
    );
    sync = createPrefsSync({ api });
    sync.setServer(SERVER);
    setTheme('light');
    await flush();
    expect(patch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem(PENDING_PREFS_KEY) ?? '{}')).toEqual({ theme: 'light' });
    fail = false;
    window.dispatchEvent(new Event('online'));
    await flush();
    expect(patch).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem(PENDING_PREFS_KEY)).toBeNull();
  });

  test('a rejected value (422) is dropped, not resent forever', async () => {
    const { api } = fakeApi(() =>
      Promise.reject(new ApiError({ status: 422, code: 'validation_failed' })),
    );
    sync = createPrefsSync({ api });
    sync.setServer(SERVER);
    setTheme('dark');
    await flush();
    expect(localStorage.getItem(PENDING_PREFS_KEY)).toBeNull();
  });

  test('reset (sign-out) forgets the queue and stops sending', async () => {
    const { api, patch } = fakeApi();
    sync = createPrefsSync({ api });
    setTheme('dark');
    sync.reset();
    expect(localStorage.getItem(PENDING_PREFS_KEY)).toBeNull();
    setTheme('light');
    await sync.flush();
    expect(patch).not.toHaveBeenCalled();
  });

  test('changes while a PATCH is in flight are sent after it', async () => {
    let release: (() => void) | undefined;
    const { api, patch } = fakeApi(
      (_p, { body }) =>
        new Promise((resolve) => {
          release = () => resolve({ ...SERVER, ...body });
        }),
    );
    sync = createPrefsSync({ api });
    sync.setServer(SERVER);
    setTheme('light');
    await flush();
    setDataSaver(true);
    await flush();
    expect(patch).toHaveBeenCalledTimes(1);
    release?.();
    await flush();
    await flush();
    expect(patch).toHaveBeenCalledTimes(2);
    expect(patch.mock.calls[1]?.[1]).toEqual({ body: { data_saver: true } });
  });
});

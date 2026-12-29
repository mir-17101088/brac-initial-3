import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  autoLite,
  clearDataSaverOverride,
  getDataSaver,
  initLite,
  LITE_STORAGE_KEY,
  resetDataSaverForTests,
  setDataSaver,
  subscribeDataSaver,
} from './lite.ts';

const root = document.documentElement;

function device(over: Record<string, unknown>) {
  vi.stubGlobal('navigator', { ...over });
}

beforeEach(() => {
  localStorage.clear();
  root.className = '';
});

afterEach(() => {
  resetDataSaverForTests();
  vi.unstubAllGlobals();
});

describe('autoLite (same test as the boot script)', () => {
  test.each([
    [{ connection: { saveData: true } }, true],
    [{ connection: { effectiveType: '2g' } }, true],
    [{ connection: { effectiveType: 'slow-2g' } }, true],
    [{ connection: { effectiveType: '3g' } }, false],
    [{ deviceMemory: 1 }, true],
    [{ deviceMemory: 2, hardwareConcurrency: 2 }, true],
    [{ deviceMemory: 4, hardwareConcurrency: 8 }, false],
    [{}, false],
  ])('%o → %s', (nav, want) => {
    expect(autoLite(nav)).toBe(want);
  });
  test('no navigator → off', () => {
    expect(autoLite(undefined)).toBe(false);
  });
});

describe('data saver store', () => {
  test("stored '1' turns it on; '0' keeps it off on a weak device", () => {
    device({ hardwareConcurrency: 2 });
    localStorage.setItem(LITE_STORAGE_KEY, '1');
    expect(initLite()).toBe(true);
    expect(root.classList.contains('lite')).toBe(true);
    localStorage.setItem(LITE_STORAGE_KEY, '0');
    expect(initLite()).toBe(false);
    expect(root.classList.contains('lite')).toBe(false);
    localStorage.removeItem(LITE_STORAGE_KEY);
    expect(initLite()).toBe(true);
  });

  test("switching off on a weak device stores '0'; elsewhere back to automatic", () => {
    device({ hardwareConcurrency: 2 });
    initLite();
    setDataSaver(false);
    expect(localStorage.getItem(LITE_STORAGE_KEY)).toBe('0');
    device({ hardwareConcurrency: 8, deviceMemory: 8 });
    setDataSaver(true);
    expect(localStorage.getItem(LITE_STORAGE_KEY)).toBe('1');
    setDataSaver(false);
    expect(localStorage.getItem(LITE_STORAGE_KEY)).toBeNull();
  });

  test('notifies only on change and drops glass while on', () => {
    device({ hardwareConcurrency: 8, deviceMemory: 8 });
    vi.stubGlobal('CSS', { supports: () => true });
    initLite();
    expect(root.classList.contains('glass')).toBe(true);
    const fn = vi.fn();
    subscribeDataSaver(fn);
    setDataSaver(true);
    expect(getDataSaver()).toBe(true);
    expect(root.classList.contains('glass')).toBe(false);
    expect(root.classList.contains('lite')).toBe(true);
    setDataSaver(true);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  test("clearDataSaverOverride drops a stored '1' but keeps a user's '0'", () => {
    device({ hardwareConcurrency: 8, deviceMemory: 8 });
    localStorage.setItem(LITE_STORAGE_KEY, '1');
    initLite();
    clearDataSaverOverride();
    expect(localStorage.getItem(LITE_STORAGE_KEY)).toBeNull();
    expect(getDataSaver()).toBe(false);
    localStorage.setItem(LITE_STORAGE_KEY, '0');
    clearDataSaverOverride();
    expect(localStorage.getItem(LITE_STORAGE_KEY)).toBe('0');
  });
});

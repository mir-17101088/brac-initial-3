import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  getResolvedTheme,
  getThemePref,
  initTheme,
  readStoredTheme,
  resetThemeForTests,
  setTheme,
  subscribeTheme,
  THEME_STORAGE_KEY,
} from './theme.ts';

interface FakeMql {
  matches: boolean;
  media: string;
  listeners: Set<() => void>;
  addEventListener?: (type: string, fn: () => void) => void;
  removeEventListener?: (type: string, fn: () => void) => void;
  addListener: (fn: () => void) => void;
  removeListener: (fn: () => void) => void;
}

function fakeMatchMedia(dark: boolean, modern = true) {
  const mql: FakeMql = {
    matches: dark,
    media: '(prefers-color-scheme: dark)',
    listeners: new Set(),
    addListener: (fn) => mql.listeners.add(fn),
    removeListener: (fn) => mql.listeners.delete(fn),
  };
  if (modern) {
    mql.addEventListener = (_t, fn) => mql.listeners.add(fn);
    mql.removeEventListener = (_t, fn) => mql.listeners.delete(fn);
  }
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => mql),
  );
  return {
    mql,
    flip(next: boolean) {
      mql.matches = next;
      mql.listeners.forEach((fn) => fn());
    },
  };
}

const root = document.documentElement;
let meta: HTMLMetaElement;

beforeEach(() => {
  localStorage.clear();
  root.removeAttribute('data-theme');
  root.removeAttribute('data-theme-pref');
  root.className = '';
  meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = '#FFFFFF';
  document.head.append(meta);
});

afterEach(() => {
  resetThemeForTests();
  meta.remove();
  vi.unstubAllGlobals();
});

describe('theme controller', () => {
  /** Someone who chose to follow the phone. */
  const follow = () =>
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ p: 'system', at: 1 }));

  test('init without a stored preference is night, whatever the device says', () => {
    fakeMatchMedia(false);
    expect(initTheme()).toBe('dark');
    expect(getResolvedTheme()).toBe('dark');
    expect(root.getAttribute('data-theme')).toBe('dark');
    expect(root.getAttribute('data-theme-pref')).toBe('dark');
    expect(meta.content).toBe('#0d070d');
  });

  test('?theme=light forces a theme and is remembered', () => {
    fakeMatchMedia(true);
    window.history.replaceState(null, '', '/?theme=light');
    expect(initTheme()).toBe('light');
    window.history.replaceState(null, '', '/');
    expect(initTheme()).toBe('light');
  });

  test('a stored preference beats the device', () => {
    fakeMatchMedia(true);
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ p: 'light', at: 5 }));
    expect(initTheme()).toBe('light');
    expect(root.getAttribute('data-theme')).toBe('light');
    expect(meta.content).toBe('#e9ecf1');
  });

  test('bad stored JSON reads as no preference', () => {
    localStorage.setItem(THEME_STORAGE_KEY, '{oops');
    expect(readStoredTheme()).toBeNull();
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ p: 'purple', at: 1 }));
    expect(readStoredTheme()).toBeNull();
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ p: 'dark', at: 'x' }));
    expect(readStoredTheme()).toEqual({ p: 'dark', at: 0 });
  });

  test('setTheme applies at once, persists with a timestamp and notifies', () => {
    fakeMatchMedia(false);
    initTheme();
    const fn = vi.fn();
    const off = subscribeTheme(fn);
    setTheme('light', { at: 42 });
    expect(getThemePref()).toBe('light');
    expect(root.getAttribute('data-theme')).toBe('light');
    expect(root.getAttribute('data-theme-pref')).toBe('light');
    expect(JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) ?? '')).toEqual({
      p: 'light',
      at: 42,
    });
    expect(fn).toHaveBeenCalledTimes(1);
    setTheme('light');
    expect(fn).toHaveBeenCalledTimes(1);
    off();
  });

  test('persist: false leaves storage alone', () => {
    fakeMatchMedia(false);
    initTheme();
    setTheme('dark', { persist: false });
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(root.getAttribute('data-theme')).toBe('dark');
  });

  test('theme-swap is set for one frame when the applied theme changes', () => {
    fakeMatchMedia(false);
    const frames: (() => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => frames.push(cb));
    initTheme();
    root.classList.remove('theme-swap');
    frames.length = 0;
    setTheme('light');
    expect(root.classList.contains('theme-swap')).toBe(true);
    frames.forEach((cb) => cb());
    expect(root.classList.contains('theme-swap')).toBe(false);
    // Same applied theme: no swap.
    frames.length = 0;
    setTheme('light');
    expect(root.classList.contains('theme-swap')).toBe(false);
  });

  test('while "system", device changes re-apply; a fixed choice ignores them', () => {
    const device = fakeMatchMedia(false);
    follow();
    initTheme();
    const fn = vi.fn();
    subscribeTheme(fn);
    device.flip(true);
    expect(getResolvedTheme()).toBe('dark');
    expect(fn).toHaveBeenCalledTimes(1);
    setTheme('light');
    expect(device.mql.listeners.size).toBe(0);
    device.flip(false);
    device.flip(true);
    expect(getResolvedTheme()).toBe('light');
  });

  test('old WebViews without MediaQueryList.addEventListener use addListener', () => {
    const device = fakeMatchMedia(false, false);
    follow();
    initTheme();
    expect(device.mql.listeners.size).toBe(1);
    device.flip(true);
    expect(root.getAttribute('data-theme')).toBe('dark');
    setTheme('dark');
    expect(device.mql.listeners.size).toBe(0);
  });

  test('blocked storage still applies the choice', () => {
    fakeMatchMedia(false);
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    initTheme();
    expect(() => setTheme('dark')).not.toThrow();
    expect(root.getAttribute('data-theme')).toBe('dark');
    spy.mockRestore();
  });
});

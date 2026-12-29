import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';

// The store is module state: every test gets a fresh copy.
const fresh = () => import('./index.ts');

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  document.documentElement.lang = '';
});

test('Bangla by default', async () => {
  const i18n = await fresh();
  expect(i18n.getLang()).toBe('bn');
  expect(i18n.DEFAULT_LANG).toBe('bn');
});

test('isLang accepts only bn and en', async () => {
  const { isLang } = await fresh();
  expect(isLang('bn')).toBe(true);
  expect(isLang('en')).toBe(true);
  for (const v of ['', 'BN', 'bn-BD', 'fr', null, undefined, 0]) expect(isLang(v)).toBe(false);
});

test('langAttr marks only text in the other language', async () => {
  const { langAttr } = await fresh();
  expect(langAttr('en', 'bn')).toBe('en'); // BCUP inside the Bangla UI
  expect(langAttr('bn', 'en')).toBe('bn'); // a Bangla fallback in the English UI
  expect(langAttr('bn', 'bn')).toBeUndefined();
  expect(langAttr('en', 'en')).toBeUndefined();
});

test('applyHtmlLang sets <html lang>, or the root it is given', async () => {
  const { applyHtmlLang } = await fresh();
  applyHtmlLang('en');
  expect(document.documentElement.lang).toBe('en');
  const root = document.createElement('div');
  applyHtmlLang('bn', root);
  expect(root.lang).toBe('bn');
  expect(document.documentElement.lang).toBe('en');
});

test('toggle persists, sets <html lang> and notifies subscribers', async () => {
  const i18n = await fresh();
  const seen: string[] = [];
  const off = i18n.subscribeLang(() => seen.push(i18n.getLang()));
  await i18n.toggleLang();
  expect(i18n.getLang()).toBe('en');
  expect(localStorage.getItem(i18n.LANG_STORAGE_KEY)).toBe('en');
  expect(document.documentElement.lang).toBe('en');
  await i18n.toggleLang();
  expect(i18n.getLang()).toBe('bn');
  expect(localStorage.getItem(i18n.LANG_STORAGE_KEY)).toBe('bn');
  off();
  await i18n.toggleLang();
  expect(seen).toEqual(['en', 'bn']);
});

test('initLang restores the stored language; anything else means Bangla', async () => {
  localStorage.setItem('brac-directory.lang', 'en');
  let i18n = await fresh();
  expect(await i18n.initLang()).toBe('en');
  expect(document.documentElement.lang).toBe('en');

  for (const junk of ['fr', '', 'EN']) {
    vi.resetModules();
    localStorage.setItem('brac-directory.lang', junk);
    i18n = await fresh();
    expect(await i18n.initLang()).toBe('bn');
    expect(document.documentElement.lang).toBe('bn');
  }
});

test('storage that throws on read or write never breaks the switch', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('blocked', 'SecurityError');
  });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
  const i18n = await fresh();
  expect(await i18n.initLang()).toBe('bn');
  await i18n.setLang('en');
  expect(i18n.getLang()).toBe('en');
  expect(document.documentElement.lang).toBe('en');
});

test('a localStorage getter that throws (site data blocked) is survived too', async () => {
  vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('blocked', 'SecurityError');
  });
  const i18n = await fresh();
  expect(await i18n.initLang()).toBe('bn');
  await i18n.setLang('en');
  expect(i18n.getLang()).toBe('en');
});

test('useLang re-renders on change', async () => {
  const i18n = await fresh();
  const { result } = renderHook(() => i18n.useLang());
  expect(result.current).toBe('bn');
  await act(() => i18n.setLang('en'));
  expect(result.current).toBe('en');
  await act(() => i18n.toggleLang());
  expect(result.current).toBe('bn');
});

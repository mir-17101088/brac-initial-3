import { render } from '@testing-library/react';
import { createElement } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import type { EnDict } from './index.ts';

const fresh = () => import('./index.ts');

const bn = {
  'hero.title': 'জেলা ডিরেক্টরি',
  'hero.branchCount': '{n}টি শাখা',
  'hero.code': 'কোড {code}',
  'hero.pair': '{a} ও {b}',
  'hero.again': '{n}, আবার {n}',
  'count.suffix': 'টি',
} as const;

const en: EnDict<typeof bn> = {
  'hero.title': 'District directory',
  'hero.branchCount': '{n} branches',
  'hero.code': 'Code {code}',
  'hero.pair': '{a} and {b}',
  'hero.again': '{n}, again {n}',
  'count.suffix': '',
};

/** A loader the test resolves or rejects by hand. */
function deferred() {
  let resolve!: (d: EnDict<typeof bn>) => void;
  let reject!: (e: Error) => void;
  const promise = new Promise<EnDict<typeof bn>>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  document.documentElement.lang = '';
});

test('Bangla text with placeholders; numbers follow the UI language', async () => {
  const { defineStrings } = await fresh();
  const t = defineStrings('district', bn, () => Promise.resolve(en));
  expect(t.ns).toBe('district');
  expect(t('hero.title')).toBe('জেলা ডিরেক্টরি');
  expect(t('hero.branchCount', { n: 35 })).toBe('৩৫টি শাখা');
  expect(t('hero.branchCount', { n: 0 })).toBe('০টি শাখা');
  expect(t('hero.branchCount', { n: -3 })).toBe('-৩টি শাখা');
  expect(t('hero.branchCount', { n: 1234567.891 })).toBe('১২,৩৪,৫৬৭.৮৯টি শাখা');
  expect(t('hero.branchCount', { n: '৩৫' })).toBe('৩৫টি শাখা'); // strings go in as given
  expect(t('hero.code', { code: 'BCUP-12' })).toBe('কোড BCUP-12');
  expect(t('hero.again', { n: 2 })).toBe('২, আবার ২');
});

test('English loads on the first switch only, then stays loaded', async () => {
  const { defineStrings, setLang, toggleLang, getLang } = await fresh();
  const loadEn = vi.fn(() => Promise.resolve(en));
  const t = defineStrings('district', bn, loadEn);
  expect(loadEn).not.toHaveBeenCalled(); // Bangla is bundled; nothing fetched up front
  await setLang('en');
  expect(getLang()).toBe('en');
  expect(t('hero.title')).toBe('District directory');
  expect(t('hero.branchCount', { n: 1234567 })).toBe('12,34,567 branches');
  expect(t('count.suffix')).toBe(''); // an intentionally empty English string is kept
  await toggleLang();
  expect(t('hero.title')).toBe('জেলা ডিরেক্টরি');
  await toggleLang();
  expect(loadEn).toHaveBeenCalledTimes(1);
});

test('feature dictionaries merge by namespace without colliding', async () => {
  const { defineStrings, setLang } = await fresh();
  const a = defineStrings('home', { title: 'হোম' } as const, () =>
    Promise.resolve({ title: 'Home' }),
  );
  const b = defineStrings('map', { title: 'মানচিত্র' } as const, () =>
    Promise.resolve({ title: 'Map' }),
  );
  expect([a('title'), b('title')]).toEqual(['হোম', 'মানচিত্র']);
  await setLang('en'); // loads every registered feature's English
  expect([a('title'), b('title')]).toEqual(['Home', 'Map']);
});

test('if English fails to load, the switch rejects, stays in Bangla, and can retry', async () => {
  const { defineStrings, setLang, getLang, LANG_STORAGE_KEY } = await fresh();
  const loadEn = vi
    .fn<() => Promise<EnDict<typeof bn>>>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(en);
  const t = defineStrings('district', bn, loadEn);
  await expect(setLang('en')).rejects.toThrow('offline');
  expect(getLang()).toBe('bn');
  expect(t('hero.title')).toBe('জেলা ডিরেক্টরি');
  expect(localStorage.getItem(LANG_STORAGE_KEY)).toBeNull();
  await setLang('en');
  expect(t('hero.title')).toBe('District directory');
  expect(loadEn).toHaveBeenCalledTimes(2);
});

test('overlapping switches: the last one wins', async () => {
  const { defineStrings, setLang, getLang } = await fresh();
  const d = deferred();
  defineStrings('district', bn, () => d.promise);
  const toEn = setLang('en');
  await setLang('bn');
  d.resolve(en);
  await toEn;
  expect(getLang()).toBe('bn');
  expect(document.documentElement.lang).toBe('bn');
});

test('a feature registered while English is on shows Bangla, then English with a re-render', async () => {
  const { defineStrings, setLang, subscribeLang } = await fresh();
  await setLang('en');
  const d = deferred();
  const notified = vi.fn();
  subscribeLang(notified);
  const t = defineStrings('district', bn, () => d.promise);
  expect(t('hero.title')).toBe('জেলা ডিরেক্টরি'); // never an empty block
  d.resolve(en);
  await d.promise;
  await Promise.resolve();
  expect(notified).toHaveBeenCalledTimes(1);
  expect(t('hero.title')).toBe('District directory');
});

test('initLang: stored English that cannot load opens in Bangla and keeps the preference', async () => {
  localStorage.setItem('brac-directory.lang', 'en');
  const { defineStrings, initLang } = await fresh();
  defineStrings('district', bn, () => Promise.reject(new Error('offline')));
  expect(await initLang()).toBe('bn');
  expect(document.documentElement.lang).toBe('bn');
  expect(localStorage.getItem('brac-directory.lang')).toBe('en');
});

test('loadStrings: Bangla resolves at once; English loads every registered feature', async () => {
  const { defineStrings, loadStrings } = await fresh();
  const loadEn = vi.fn(() => Promise.resolve(en));
  defineStrings('district', bn, loadEn);
  await loadStrings('bn');
  expect(loadEn).not.toHaveBeenCalled();
  await loadStrings('en');
  await loadStrings('en');
  expect(loadEn).toHaveBeenCalledTimes(1);
});

test('rich(): React-node slots, e.g. a lang="en" fragment', async () => {
  const { defineStrings } = await fresh();
  const t = defineStrings('district', bn, () => Promise.resolve(en));
  const code = createElement('span', { lang: 'en' }, 'BCUP');
  const { container } = render(createElement('p', null, t.rich('hero.code', { code })));
  expect(container.innerHTML).toBe('<p>কোড <span lang="en">BCUP</span></p>');
  const plain = render(createElement('p', null, t.rich('hero.branchCount', { n: 35 })));
  expect(plain.container.textContent).toBe('৩৫টি শাখা');
  const none = render(createElement('p', null, t.rich('hero.title')));
  expect(none.container.textContent).toBe('জেলা ডিরেক্টরি');
});

test('keys and placeholders are type-checked; a missing value stays visible', async () => {
  const { defineStrings } = await fresh();
  const t = defineStrings('district', bn, () => Promise.resolve(en));
  // @ts-expect-error unknown key
  expect(t('hero.nope')).toBe('hero.nope');
  // @ts-expect-error {n} is required
  expect(t('hero.branchCount')).toBe('{n}টি শাখা');
  // @ts-expect-error {b} is missing
  expect(t('hero.pair', { a: 'ক' })).toBe('ক ও {b}');
  // @ts-expect-error no placeholders, so no values
  expect(t('hero.title', { n: 1 })).toBe('জেলা ডিরেক্টরি');
  // @ts-expect-error English must cover every Bangla key
  const partial: EnDict<typeof bn> = { 'hero.title': 'x' };
  expect(partial).toBeTruthy();
});

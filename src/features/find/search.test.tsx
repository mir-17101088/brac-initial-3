import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiClientProvider, type ApiClient, type Atlas } from '../../api/index.ts';
import { FindPage } from './FindPage.tsx';

vi.mock('../../ui/atlas/AtlasProvider.tsx', () => ({ useStage: () => undefined }));

const district = (id: string, slug: string, name: string, name_en: string) => ({
  ...{ id, slug, name, name_en, division_id: '30', outline: '', label: [0, 0], mark: 'M0 0' },
  ...{ neighbours: [], upazila_count: 0, point_total: 0, points_by_type: {}, picture: null },
  has_guide: false,
});
const atlas = {
  updated_at: '2026-12-30T00:00:00+06:00',
  service_point_total: 2,
  point_types: [{ id: 'mf', name: 'মাইক্রোফাইন্যান্স শাখা', count: 2 }],
  divisions: [{ id: '30', name: 'ঢাকা', district_ids: ['26', '82'] }],
  districts: [
    district('26', 'dhaka', 'ঢাকা', 'Dhaka'),
    district('82', 'rajbari', 'রাজবাড়ী', 'Rajbari'),
  ],
  landscapes: [],
} as unknown as Atlas;
const centre = (id: string, name: string) => ({ id, name, district_id: '26', area: 'সাভার' });
const found = (names: string[], rest: { total?: number; near?: boolean } = {}) => ({
  items: names.map((n, i) => centre(String(i + 1), n)),
  total: names.length,
  near: false,
  ...rest,
});

interface Asked {
  q: string;
  signal: AbortSignal;
  answer: (body: unknown) => Promise<void>;
  fail: () => Promise<void>;
}
let asked: Asked[];
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(async () => {
  vi.useFakeTimers();
  localStorage.clear();
  asked = [];
  const get = (path: string, init?: { params: { query: { q: string } }; signal: AbortSignal }) => {
    if (path === '/atlas') return Promise.resolve(atlas);
    if (path !== '/service-points/search' || !init) return new Promise(() => undefined);
    return new Promise((resolve, reject) => {
      const settle = (how: () => void) => async () => {
        how();
        await pass(10);
      };
      asked.push({
        q: init.params.query.q,
        signal: init.signal,
        answer: (body) => settle(() => resolve(body))(),
        fail: settle(() => reject(new Error('503'))),
      });
    });
  };
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false, networkMode: 'offlineFirst' } },
        })
      }
    >
      <ApiClientProvider client={{ get } as unknown as ApiClient}>
        <MemoryRouter initialEntries={['/find']}>
          <Routes>
            <Route path="/find" element={<FindPage />} />
            <Route path="*" element={null} />
          </Routes>
          <Where />
        </MemoryRouter>
      </ApiClientProvider>
    </QueryClientProvider>,
  );
  await pass(10);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const Where = () => <i data-testid="where">{useLocation().pathname}</i>;
const field = () => screen.getByRole('textbox');
const status = () => screen.getByRole('status').textContent;
const where = () => screen.getByTestId('where').textContent;
const type = (text: string) => fireEvent.change(field(), { target: { value: text } });
const enter = () => fireEvent.keyDown(field(), { key: 'Enter' });
const row = (name: string) => screen.queryByRole('link', { name: new RegExp(name) });

describe('searching centres', () => {
  test('one request per pause in typing, from two characters on', async () => {
    type('s');
    await pass(1000);
    expect(asked).toHaveLength(0);
    for (const text of ['sa', 'sav', 'sava', 'savar']) {
      type(text);
      await pass(100);
    }
    expect(asked).toHaveLength(0);
    await pass(300);
    expect(asked.map((a) => a.q)).toEqual(['savar']);
    type('savar ');
    await pass(1000);
    expect(asked).toHaveLength(1);
  });

  test('says that it is searching, never "not found", until the answer is there', async () => {
    type('savar');
    expect(status()).toBe('কেন্দ্র: খোঁজা হচ্ছে');
    await pass(400);
    expect(status()).toBe('কেন্দ্র: খোঁজা হচ্ছে');
    await asked[0]!.answer(found(['Savar']));
    expect(status()).toBe('কেন্দ্র: ১টি পাওয়া গেছে।');
    expect(row('Savar')?.getAttribute('href')).toBe('/o/1');
  });

  test('the last answer stays, marked as old, and what nobody waits for is cancelled', async () => {
    type('savar');
    await pass(300);
    await asked[0]!.answer(found(['Savar']));
    type('savar b');
    await pass(300);
    expect(row('Savar')?.closest('ul')?.getAttribute('aria-busy')).toBe('true');
    expect(status()).toBe('কেন্দ্র: খোঁজা হচ্ছে');
    type('savar ba');
    await pass(300);
    expect(asked.map((a) => a.signal.aborted)).toEqual([false, true, false]);
    await asked[2]!.answer(found(['Savar Bazar']));
    expect(row('Savar Bazar')?.closest('ul')?.getAttribute('aria-busy')).toBe('false');
    // An empty field ends it: the next search starts without old rows.
    type('');
    type('ghior');
    expect(row('Savar')).toBeNull();
  });

  test('failed: says so and asks again', async () => {
    type('savar');
    await pass(300);
    await asked[0]!.fail();
    expect(status()).toBe('কেন্দ্র: কেন্দ্র খোঁজা গেল না।');
    fireEvent.click(screen.getByRole('button', { name: 'আবার চেষ্টা করুন' }));
    await pass(10);
    expect(status()).toBe('কেন্দ্র: খোঁজা হচ্ছে');
    await asked[1]!.answer(found(['Savar']));
    expect(row('Savar')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'আবার চেষ্টা করুন' })).toBeNull();
  });

  test('no line: says so, and asks by itself when the line is back', async () => {
    const line = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    type('savar');
    await pass(300);
    await asked[0]!.fail();
    expect(status()).toBe('কেন্দ্র: ইন্টারনেট নেই। সংযোগ ফিরলে কেন্দ্র খোঁজা হবে।');
    line.mockReturnValue(true);
    act(() => void window.dispatchEvent(new Event('online')));
    await pass(10);
    await asked[1]!.answer(found(['Savar']));
    expect(row('Savar')).not.toBeNull();
  });

  test('nothing found: says so with help; beside a district in one line', async () => {
    type('xqxq');
    await pass(300);
    await asked[0]!.answer(found([]));
    expect(status()).toContain('"xqxq" দিয়ে কিছু পাওয়া যায়নি।');
    expect(status()).toContain('বানান দেখে নিন');
    type('রাজবাড়ী');
    await pass(300);
    await asked[1]!.answer(found([]));
    expect(row('রাজবাড়ী')).not.toBeNull();
    expect(status()).toBe('কেন্দ্র: এই নামে কোনো কেন্দ্র নেই।');
  });

  test('only near, and more than 20: both are said', async () => {
    type('savar xyz');
    await pass(300);
    await asked[0]!.answer(found(['Savar'], { near: true }));
    expect(status()).toBe('কেন্দ্র: সব শব্দ মেলে এমন কেন্দ্র নেই। কাছাকাছি আছে ১টি।');
    enter();
    expect(where()).toBe('/find');
    type('savar');
    await pass(300);
    await asked[1]!.answer(found(['Savar', 'Savar Bazar'], { total: 55 }));
    expect(status()).toBe(
      'কেন্দ্র: ৫৫টি পাওয়া গেছে, নিচে প্রথম ২টি। উপজেলা বা জেলার নাম যোগ করলে তালিকা ছোট হবে।',
    );
  });

  test('Enter opens the first row of this text only; before that it asks at once', async () => {
    type('savar');
    await pass(300);
    await asked[0]!.answer(found(['Savar']));
    type('ghior');
    enter();
    await pass(10);
    expect(where()).toBe('/find');
    expect(asked.map((a) => a.q)).toEqual(['savar', 'ghior']);
    await asked[1]!.answer({ ...found([]), items: [centre('77', 'Ghior')], total: 1 });
    enter();
    expect(where()).toBe('/o/77');
  });

  test('Enter takes a district at once: the phone knows them all', () => {
    type('rajbari');
    enter();
    expect(where()).toBe('/d/rajbari');
  });
});

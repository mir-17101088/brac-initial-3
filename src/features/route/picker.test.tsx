import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ApiClientProvider, type ApiClient } from '../../api/index.ts';
import { Picker } from './Picker.tsx';

vi.mock('../../ui/atlas/AtlasProvider.tsx', () => ({ useAtlas: () => ({ engine: null }) }));

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('finds centres like the search page: one request per pause, says how it stands, picks one', async () => {
  const picked = vi.fn();
  const atlas = { point_types: [], divisions: [], districts: [], landscapes: [] };
  const answers = [
    Promise.reject(new Error('503')),
    Promise.resolve({
      items: [{ id: '892', name: 'Goalanda', district_id: '82', area: 'গোয়ালন্দ' }],
      total: 1,
      near: false,
    }),
  ];
  answers[0]!.catch(() => undefined);
  const search = vi.fn(() => answers.shift());
  const get = (path: string) =>
    path === '/atlas'
      ? Promise.resolve(atlas)
      : path === '/service-points/search'
        ? search()
        : new Promise(() => undefined);
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ApiClientProvider client={{ get } as unknown as ApiClient}>
        <Picker side="from" current={undefined} onPick={picked} />
      </ApiClientProvider>
    </QueryClientProvider>,
  );
  await pass(10);
  for (const text of ['go', 'goal', 'goalondo']) {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: text } });
    await pass(100);
  }
  expect(search).not.toHaveBeenCalled();
  expect(screen.getByRole('status').textContent).toBe('কেন্দ্র: খোঁজা হচ্ছে');
  await pass(300);
  expect(search).toHaveBeenCalledTimes(1);
  await pass(10);
  expect(screen.getByRole('status').textContent).toBe('কেন্দ্র: কেন্দ্র খোঁজা গেল না।');
  fireEvent.click(screen.getByRole('button', { name: 'আবার চেষ্টা করুন' }));
  await pass(10);
  fireEvent.click(screen.getByRole('button', { name: /Goalanda/ }));
  expect(picked).toHaveBeenCalledWith('o-892');
});

import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import {
  getPageChrome,
  setPageChrome,
  setTitleSeen,
  subscribePageChrome,
  usePageChrome,
} from './chrome.ts';

describe('usePageChrome', () => {
  afterEach(() => {
    setTitleSeen(false);
    setPageChrome({})();
  });

  test('the mounted page sets the values and clears only its own on unmount', () => {
    const seen: (string | undefined)[] = [];
    const off = subscribePageChrome(() => seen.push(getPageChrome().title));
    const a = renderHook(({ title }) => usePageChrome({ title, up: '/map' }), {
      initialProps: { title: 'রাজবাড়ী' },
    });
    expect(getPageChrome()).toMatchObject({ title: 'রাজবাড়ী', up: '/map' });
    a.rerender({ title: 'ফরিদপুর' });
    expect(getPageChrome().title).toBe('ফরিদপুর');
    // A newer page takes over; the older one unmounting leaves it alone.
    const b = renderHook(() => usePageChrome({ title: 'অফিস' }));
    a.unmount();
    expect(getPageChrome().title).toBe('অফিস');
    b.unmount();
    expect(getPageChrome().title).toBeUndefined();
    expect(seen).toContain('ফরিদপুর');
    off();
  });

  test('the h1 being on screen outlives a title change', () => {
    setTitleSeen(true);
    const a = renderHook(() => usePageChrome({ title: 'রাজবাড়ী' }));
    expect(getPageChrome()).toMatchObject({ title: 'রাজবাড়ী', titleSeen: true });
    a.unmount();
    expect(getPageChrome().titleSeen).toBe(true);
  });
});

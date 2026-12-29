import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useDock } from './use-dock.ts';

let bar: HTMLElement;
let atEnd: (seen: boolean) => void;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div><a href="/">হোম</a></div><i></i>';
  bar = document.querySelector('div')!;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(tell: (e: { isIntersecting: boolean }[]) => void) {
        atEnd = (isIntersecting) => tell([{ isIntersecting }]);
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('scrollY', 0);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute('data-stage');
});

const open = () => {
  const end = document.querySelector('i');
  const hook = renderHook(({ page }) => useDock({ current: bar }, { current: end }, page), {
    initialProps: { page: '/' },
  });
  vi.advanceTimersByTime(500);
  return hook;
};
/** Scrolls to y, one frame at a time. */
function to(...ys: number[]) {
  for (const y of ys) {
    vi.stubGlobal('scrollY', y);
    window.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(20);
  }
  return bar.hasAttribute('data-short');
}

test('short after reading on, tall after turning back', () => {
  open();
  expect(to(60, 100)).toBe(false); // too near the top
  expect(to(140)).toBe(true);
  expect(to(130, 120)).toBe(true); // a small move back is no decision
  expect(to(110)).toBe(false);
  expect(to(140)).toBe(false); // counting starts again
  expect(to(170)).toBe(true);
  expect(to(40)).toBe(false);
});

test('tall at the end of the page, on focus and on a new page', () => {
  const { rerender } = open();
  expect(to(100, 200)).toBe(true);
  atEnd(true);
  expect(bar.hasAttribute('data-short')).toBe(false);
  expect(to(300)).toBe(false);
  atEnd(false);
  expect(to(360)).toBe(true);
  bar.querySelector('a')!.focus();
  expect(bar.hasAttribute('data-short')).toBe(false);
  expect(to(420)).toBe(true);
  rerender({ page: '/play' });
  expect(bar.hasAttribute('data-short')).toBe(false);
  expect(to(500, 600)).toBe(false); // the restored scroll settles first
});

test('always tall over a full-screen map', () => {
  document.documentElement.setAttribute('data-stage', 'full');
  open();
  expect(to(100, 200, 300)).toBe(false);
});

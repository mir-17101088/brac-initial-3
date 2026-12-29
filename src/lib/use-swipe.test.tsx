import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useSwipe } from './use-swipe.ts';

let block: HTMLElement;
beforeEach(() => {
  document.body.innerHTML =
    '<section><p>লেখা</p><ul><li>ছবি</li></ul><input /><textarea></textarea><canvas></canvas><canvas data-still></canvas></section>';
  block = document.querySelector('section')!;
  // jsdom has no layout, so the sideways rail gets its widths by hand.
  const rail = document.querySelector('ul')!;
  rail.style.overflowX = 'auto';
  Object.defineProperty(rail, 'scrollWidth', { value: 900 });
  Object.defineProperty(rail, 'clientWidth', { value: 300 });
  vi.stubGlobal('innerWidth', 390);
});
afterEach(() => vi.unstubAllGlobals());

type Point = [x: number, y: number];

function fire(type: string, target: Element, [clientX, clientY]: Point, time: number, fingers = 1) {
  const e = new Event(type, { bubbles: true });
  const touch = { clientX, clientY };
  Object.defineProperties(e, {
    touches: { value: type === 'touchstart' ? Array.from({ length: fingers }, () => touch) : [] },
    changedTouches: { value: [touch] },
    timeStamp: { value: time },
  });
  target.dispatchEvent(e);
}
function flick(from: Point, to: Point, { on = 'p', ms = 200, fingers = 1 } = {}) {
  const target = document.querySelector(on)!;
  fire('touchstart', target, from, 1000, fingers);
  fire('touchend', target, to, 1000 + ms);
}

test('left opens the next one, right the one before', () => {
  const go = vi.fn();
  renderHook(() => useSwipe({ current: block }, go));
  flick([300, 400], [200, 410]);
  flick([100, 400], [200, 390]);
  expect(go.mock.calls).toEqual([[1], [-1]]);
});

test('a still map is only a picture, so a flick over it counts', () => {
  const go = vi.fn();
  renderHook(() => useSwipe({ current: block }, go));
  flick([300, 400], [200, 400], { on: '[data-still]' });
  expect(go).toHaveBeenCalledWith(1);
});

test('a note box counts until someone writes in it', () => {
  const go = vi.fn();
  renderHook(() => useSwipe({ current: block }, go));
  flick([300, 400], [200, 400], { on: 'textarea' });
  document.querySelector('textarea')!.focus();
  flick([300, 400], [200, 400], { on: 'textarea' });
  expect(go).toHaveBeenCalledTimes(1);
});

test('anything that is not a clear flick is left alone', () => {
  const go = vi.fn();
  renderHook(() => useSwipe({ current: block }, go));
  flick([300, 400], [250, 400]); // too short
  flick([300, 400], [200, 460]); // slanted
  flick([300, 400], [200, 400], { ms: 700 }); // slow
  flick([20, 400], [200, 400]); // the browser's own back swipe
  flick([370, 400], [200, 400]);
  flick([300, 400], [200, 400], { fingers: 2 });
  flick([300, 400], [200, 400], { on: 'li' }); // a rail
  flick([300, 400], [200, 400], { on: 'input' });
  flick([300, 400], [200, 400], { on: 'canvas' }); // a live map
  flick([300, 400], [200, 400], { on: 'body' }); // outside the block
  expect(go).not.toHaveBeenCalled();
});

test('it can be switched off', () => {
  const go = vi.fn();
  renderHook(() => useSwipe({ current: block }, go, false));
  flick([300, 400], [200, 400]);
  expect(go).not.toHaveBeenCalled();
});

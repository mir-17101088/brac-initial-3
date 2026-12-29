// A sideways flick on one block, for example to open the next group of a page. It only listens:
// the page scrolls as always, and every swipe must also have a button that does the same.
import { useEffect, useRef } from 'react';

/** Chrome's own back swipe starts within 24px of the screen edge. Stay clear of it. */
const EDGE = 32;
const FAR = 56;
const STEEP = 2;
const QUICK = 600;

interface Start {
  x: number;
  y: number;
  t: number;
}

/** The finger is on something that has its own use for a sideways move. */
function taken(from: EventTarget | null, root: HTMLElement): boolean {
  let el = from instanceof Element ? from : null;
  if (el?.closest('canvas:not([data-still]), input, select')) return true;
  // A note box needs the finger only while someone writes in it.
  const box = el?.closest('textarea');
  if (box && box === document.activeElement) return true;
  for (; el && el !== root; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1) {
      const x = getComputedStyle(el).overflowX;
      if (x === 'auto' || x === 'scroll') return true;
    }
  }
  return false;
}

const selecting = () => {
  const s = window.getSelection();
  return !!s && !s.isCollapsed;
};

/**
 * Calls `onSwipe` after a clear flick inside `ref`: 1 when the finger moved left (next),
 * -1 when it moved right (the one before).
 */
export function useSwipe(
  ref: React.RefObject<HTMLElement | null>,
  onSwipe: (dir: 1 | -1) => void,
  enabled = true,
): void {
  const call = useRef(onSwipe);
  useEffect(() => {
    call.current = onSwipe;
  });
  // The element may appear later or be replaced (a new key), so the listeners sit on the document
  // and look the element up when a finger comes down.
  useEffect(() => {
    if (!enabled) return;
    let start: Start | null = null;
    const down = (e: TouchEvent) => {
      start = null;
      const root = ref.current;
      const touch = e.touches[0];
      if (!root || !touch || e.touches.length > 1) return;
      if (!(e.target instanceof Node) || !root.contains(e.target)) return;
      const x = touch.clientX;
      if (x < EDGE || x > window.innerWidth - EDGE) return;
      if (taken(e.target, root) || selecting()) return;
      start = { x, y: touch.clientY, t: e.timeStamp };
    };
    const up = (e: TouchEvent) => {
      const from = start;
      start = null;
      const touch = e.changedTouches[0];
      if (!from || !touch || e.timeStamp - from.t > QUICK) return;
      const dx = touch.clientX - from.x;
      const dy = touch.clientY - from.y;
      if (Math.abs(dx) < FAR || Math.abs(dx) < Math.abs(dy) * STEEP || selecting()) return;
      call.current(dx < 0 ? 1 : -1);
    };
    const cancel = () => {
      start = null;
    };
    const quiet = { passive: true } as const;
    document.addEventListener('touchstart', down, quiet);
    document.addEventListener('touchend', up, quiet);
    document.addEventListener('touchcancel', cancel, quiet);
    return () => {
      document.removeEventListener('touchstart', down);
      document.removeEventListener('touchend', up);
      document.removeEventListener('touchcancel', cancel);
    };
  }, [ref, enabled]);
}

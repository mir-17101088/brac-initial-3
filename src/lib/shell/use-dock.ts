// The floating bar is short while you read on and tall again as soon as you turn back. This hook
// only sets attributes on the bar, so scrolling never makes React render:
// - data-short: icons only (the styles are in the app frame's CSS);
// - data-away: the keyboard is open, so the bar steps aside.
import { useEffect } from 'react';

/** Movement in one direction that counts as "reading on" and as "turning back", in pixels. */
const DOWN = 48;
const UP = 24;
/** Near the top the bar stays tall. */
const TOP = 80;
const FROM = 120;
/** After a page change the scroll position is still settling. */
const QUIET = 400;
/** Less height than this is a browser toolbar, more is a keyboard. */
const KEYBOARD = 150;

const typing = () => !!document.activeElement?.closest('input, textarea');

/** The keyboard covers part of the page. Pinch zoom also shrinks the view, so that is undone. */
function keyboardOpen(view: VisualViewport): boolean {
  const vh = parseFloat(document.documentElement.style.getPropertyValue('--vh')) * 100;
  return typing() && view.height * view.scale < vh - KEYBOARD;
}

/** `end` is a marker at the end of the page, `page` changes with the address. */
export function useDock(
  dock: React.RefObject<HTMLElement | null>,
  end: React.RefObject<HTMLElement | null>,
  page: string,
): void {
  useEffect(() => {
    const bar = dock.current;
    if (!bar) return;
    const root = document.documentElement;
    const quiet = performance.now() + QUIET;
    let last = Math.max(0, window.scrollY);
    let run = 0;
    let frame = 0;
    let atEnd = false;
    let short = false;
    const set = (to: boolean) => {
      if (to === short) return;
      short = to;
      bar.toggleAttribute('data-short', to);
    };
    bar.removeAttribute('data-short');

    const step = () => {
      frame = 0;
      const y = Math.max(0, window.scrollY); // below 0 while an iPhone bounces
      const moved = y - last;
      last = y;
      if (y < TOP || atEnd || root.getAttribute('data-stage') === 'full') {
        run = 0;
        set(false);
        return;
      }
      // A whole screen in one frame is a jump made by the app, not a finger.
      if (!moved || performance.now() < quiet || Math.abs(moved) > window.innerHeight) {
        run = 0;
        return;
      }
      run = run > 0 === moved > 0 ? run + moved : moved;
      if (run >= DOWN && y > FROM) set(true);
      else if (run <= -UP) set(false);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(step);
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    const tall = () => {
      run = 0;
      set(false);
    };
    bar.addEventListener('focusin', tall);

    let io: IntersectionObserver | undefined;
    if (end.current && typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(([e]) => {
        atEnd = !!e?.isIntersecting;
        if (atEnd) tall();
      });
      io.observe(end.current);
    }

    const view = window.visualViewport;
    const onView = () => {
      if (view) bar.toggleAttribute('data-away', keyboardOpen(view));
    };
    onView();
    view?.addEventListener('resize', onView);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      bar.removeEventListener('focusin', tall);
      io?.disconnect();
      view?.removeEventListener('resize', onView);
    };
  }, [dock, end, page]);
}

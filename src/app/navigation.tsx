// Router glue for the app frame: "back" that goes back when there is somewhere to go, focus and
// announcement after a page change, and document.title.
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { depth } from '../lib/shell/index.ts';

/** Back to the last screen, scroll and all; opened directly, one level up. */
export function useGoBack(up: string): () => void {
  const navigate = useNavigate();
  return () => {
    if (depth() > 0) void navigate(-1);
    else void navigate(up, { replace: true });
  };
}

export const APP_NAME = 'জেলা ডিরেক্টরি';

export function useDocumentTitle(page: string | undefined): void {
  useEffect(() => {
    document.title = page ? `${page} · ${APP_NAME}` : APP_NAME;
  }, [page]);
}

/** The first part of the path: `/d/rajbari/brac` and `/d/rajbari` are the same page. */
const pageOf = (path: string) =>
  path
    .split('/')
    .slice(0, path.startsWith('/d/') || path.startsWith('/o/') ? 3 : 2)
    .join('/');

/**
 * After moving to another page (not on the first load), focus its h1 and say its title. Lazy
 * pages may paint their h1 a little later, so it tries for about a second.
 */
export function useRouteFocus(announce: (text: string) => void, title: string | undefined): void {
  const page = pageOf(useLocation().pathname);
  const last = useRef(page);
  const name = useRef(title);
  useEffect(() => {
    name.current = title;
  });
  useEffect(() => {
    if (page === last.current) return;
    last.current = page;
    let tries = 0;
    let timer = window.setTimeout(function attempt() {
      const h1 = document.querySelector<HTMLElement>('main h1');
      if (!h1 && ++tries < 10) {
        timer = window.setTimeout(attempt, 100);
        return;
      }
      // A field that asked for the cursor keeps it.
      if (h1 && !document.activeElement?.closest('main input')) {
        if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
        h1.focus({ preventScroll: true });
      }
      const text = name.current ?? h1?.textContent;
      if (text) announce(text);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [page, announce]);
}

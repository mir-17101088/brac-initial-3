// The root of every route: scroll restoration, focus and announcement after a page change, the
// document title, the toast and the thin line while a page is loading.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Outlet, ScrollRestoration, useNavigation } from 'react-router';
import { getPageChrome, subscribePageChrome } from '../../lib/shell/index.ts';
import { ToastRegion } from '../../ui/kit/Toast.tsx';
import { useDocumentTitle, useRouteFocus } from '../navigation.tsx';
import { useShellHandle } from './handle.ts';
import styles from './AtlasShell.module.css';

/** A polite live region; the same text twice in a row is said again. */
function useAnnouncer(): [string, (text: string) => void] {
  const [message, setMessage] = useState('');
  const frame = useRef(0);
  const announce = useCallback((text: string) => {
    setMessage('');
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => setMessage(text));
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return [message, announce];
}

export function RootLayout() {
  const chrome = useSyncExternalStore(subscribePageChrome, getPageChrome);
  const handle = useShellHandle();
  const title = chrome.title ?? handle.title;
  const [message, announce] = useAnnouncer();
  useDocumentTitle(title);
  useRouteFocus(announce, title);
  const loading = useNavigation().state === 'loading';
  return (
    <>
      <Outlet />
      <ScrollRestoration />
      <div className="vh" role="status" aria-live="polite">
        {message}
      </div>
      <ToastRegion />
      {loading ? (
        <div className={styles.progress} role="progressbar" aria-label="পাতা আসছে" />
      ) : null}
    </>
  );
}

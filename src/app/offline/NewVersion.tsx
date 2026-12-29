// "A new version is here": one line on top of the bottom bar. The page makes room for it, so it
// never lies over a button. It stands outside the app's own tree, because it is loaded much later
// and must not depend on a file that the new version has just replaced.
import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { getPageChrome, subscribePageChrome } from '../../lib/shell/index.ts';
import { Icon } from '../../ui/kit/Icon.tsx';
import styles from './NewVersion.module.css';

/** Somebody is writing: the keyboard takes half the screen, and the bar is hidden too. */
const isWriting = () =>
  !!document.activeElement?.matches(
    'textarea, select, input:not([type=checkbox]):not([type=radio]):not([type=file])',
  );
function onWriting(changed: () => void): () => void {
  document.addEventListener('focusin', changed);
  document.addEventListener('focusout', changed);
  return () => {
    document.removeEventListener('focusin', changed);
    document.removeEventListener('focusout', changed);
  };
}

export function NewVersion({ onUse, onClose }: { onUse: () => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  // The 60-second game puts its answers where the bar was, and the sign-in pages have no bar.
  const bare = useSyncExternalStore(subscribePageChrome, getPageChrome).bar === false;
  const hidden = useSyncExternalStore(onWriting, isWriting) || bare;
  useLayoutEffect(() => {
    if (hidden) return;
    document.documentElement.setAttribute('data-notice', '');
    return () => document.documentElement.removeAttribute('data-notice');
  }, [hidden]);
  if (hidden) return null;
  return (
    <>
      <i className={styles.fade} aria-hidden="true" />
      <div className={styles.notice}>
        <p>নতুন সংস্করণ এসেছে</p>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            onUse();
          }}
        >
          {busy ? 'চালু হচ্ছে' : 'চালু করুন'}
        </button>
        <button type="button" className={styles.close} aria-label="এখন নয়" onClick={onClose}>
          <Icon name="close" size={20} />
        </button>
      </div>
    </>
  );
}

let host: HTMLElement | undefined;

/** Shows the notice, once. Closed, it comes back only for another new version. */
export function offer(use: () => void): void {
  if (host) return;
  const el = document.createElement('div');
  el.setAttribute('role', 'status');
  document.body.append(el);
  host = el;
  const root = createRoot(el);
  const close = () => {
    root.unmount();
    el.remove();
    host = undefined;
  };
  root.render(<NewVersion onUse={use} onClose={close} />);
}

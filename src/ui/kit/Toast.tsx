// One short message at a time, above the bottom bar.
import { useEffect, useSyncExternalStore } from 'react';
import { Icon } from './Icon.tsx';
import styles from './Toast.module.css';

interface Message {
  text: string;
  /** Makes a repeated message count as new. */
  n: number;
}
let message: Message | null = null;
let n = 0;
const listeners = new Set<() => void>();
const set = (m: Message | null) => {
  message = m;
  listeners.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};

export function toast(text: string): void {
  set({ text, n: ++n });
}

/** Mounted once, in the app frame. */
export function ToastRegion() {
  const now = useSyncExternalStore(subscribe, () => message);
  useEffect(() => {
    if (!now) return;
    const timer = window.setTimeout(() => set(null), 3200);
    return () => window.clearTimeout(timer);
  }, [now]);
  return (
    <div className={styles.region} role="status">
      {now ? (
        <p key={now.n} className={styles.toast}>
          <Icon name="check" size={20} />
          {now.text}
        </p>
      ) : null}
    </div>
  );
}

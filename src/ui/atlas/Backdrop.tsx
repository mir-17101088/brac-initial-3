// The photo behind the map, edge to edge. A small blurred copy (…-mist.webp) lies over its lower
// part. That is what the see-through cards stand on, so they look frosted without any live blur.
import { useEffect, useState } from 'react';
import { HOME_PHOTO } from '../../lib/home-photo.ts';
import { useDataSaver } from '../../lib/prefs/lite.ts';
import { useWide } from '../../lib/use-wide.ts';
import { cx } from '../cx.ts';
import styles from './Stage.module.css';

// The small file (21 KB) shows first, the sharp one comes over it; data saver keeps the small one.

/** The old photo is gone once the new one has faded in. */
const FADE = 700;

export function Backdrop({ src }: { src: string | undefined }) {
  const lite = useDataSaver();
  const wide = useWide();
  const [last, setLast] = useState<string>();
  const [ready, setReady] = useState(() =>
    document.documentElement.hasAttribute('data-home') ? HOME_PHOTO : undefined,
  );
  useEffect(() => {
    if (src && ready !== src) return;
    const timer = window.setTimeout(() => setLast(src), FADE);
    return () => window.clearTimeout(timer);
  }, [src, ready]);
  return (
    <>
      {[last !== src && last, src].map((s) =>
        s ? (
          <div key={s} className={cx(styles.photo, (s === src ? ready === s : !!src) && styles.on)}>
            <img src={`${s}-600.webp`} alt="" onLoad={() => setReady(s)} />
            {lite ? null : <img src={`${s}.webp`} alt="" decoding="async" />}
            {wide ? (
              <img src={`${s}-soft.webp`} alt="" className={styles.beside} />
            ) : (
              <img src={`${s}-mist.webp`} alt="" className={styles.deep} />
            )}
          </div>
        ) : null,
      )}
    </>
  );
}

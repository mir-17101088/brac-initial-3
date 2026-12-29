import { cx } from '../cx.ts';
import styles from './Stamp.module.css';

export interface StampProps {
  /** AtlasDistrict.mark: the outline in a 64 by 64 box. */
  mark: string;
  size: number;
  /** Not yet visited: a dashed place waiting for its stamp. */
  empty?: boolean;
  /** Land with a thump: just collected. */
  fresh?: boolean;
}

/** A district's seal, collected by going there. */
export function Stamp({ mark, size, empty = false, fresh = false }: StampProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={cx(empty ? styles.empty : styles.stamp, fresh && styles.fresh)}
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="50" cy="50" r="47" className={styles.rim} />
      {empty ? null : <circle cx="50" cy="50" r="41.5" className={styles.inner} />}
      <path d={mark} transform="translate(22 22) scale(0.875)" className={styles.land} />
    </svg>
  );
}

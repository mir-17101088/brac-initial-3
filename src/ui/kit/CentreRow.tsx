// One BRAC centre in a list. Tapping it does the same as tapping its dot on the map.
import { cx } from '../cx.ts';
import styles from './Centre.module.css';

export interface CentreRowProps {
  /** In English, as BRAC's list has it; undefined while it loads. */
  name: string | undefined;
  /** Kind and area, in Bangla. */
  about: string;
  /** Distance, already in Bangla digits. */
  far?: string;
  on?: boolean;
  onPick: () => void;
}

export function CentreRow({ name, about, far, on = false, onPick }: CentreRowProps) {
  return (
    <button
      type="button"
      className={cx(styles.row, on && styles.on)}
      aria-pressed={on}
      onClick={onPick}
    >
      <span>
        <span lang="en">{name ?? ' '}</span>
        <small>{about}</small>
      </span>
      {far ? <small>{far}</small> : null}
    </button>
  );
}

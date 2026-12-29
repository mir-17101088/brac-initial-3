import type { RingState } from '../../lib/game/ring.ts';
import { cx } from '../cx.ts';
import styles from './GameRing.module.css';
import { Icon } from './Icon.tsx';

const TURN = 360 / 5;
const GAP = 14;
/** One of five arcs on a circle of radius 16 round (18, 18), clockwise from the top. */
function arc(i: number): string {
  const at = (deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(18 + 16 * Math.cos(a)).toFixed(2)} ${(18 + 16 * Math.sin(a)).toFixed(2)}`;
  };
  return `M${at(i * TURN + GAP / 2)}A16 16 0 0 1 ${at((i + 1) * TURN - GAP / 2)}`;
}
const ARCS = [0, 1, 2, 3, 4].map(arc);

/** Today's game at a glance: one arc per open clue, full with a tick when solved. */
export function GameRing({
  ring,
  size = 36,
  chosen = false,
}: {
  ring: RingState;
  size?: number;
  /** In the bar, when the games are open. */
  chosen?: boolean;
}) {
  return (
    <span
      className={cx(styles.ring, chosen && styles.chosen)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true" focusable="false">
        <circle cx="18" cy="18" r="13" className={styles.disc} />
        {ring.state === 'solved' ? (
          <circle cx="18" cy="18" r="16" className={styles.on} />
        ) : (
          ARCS.map((d, i) => (
            <path key={d} d={d} className={i < ring.arcs ? styles.on : styles.off} />
          ))
        )}
      </svg>
      <Icon
        name={ring.state === 'solved' ? 'check' : 'ask'}
        size={Math.round(size * 0.53)}
        className={styles.icon}
      />
      {ring.state === 'fresh' ? <span className={styles.dot} /> : null}
    </span>
  );
}

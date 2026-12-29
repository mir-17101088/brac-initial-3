import { Link } from 'react-router';
import { href } from '../../lib/paths/index.ts';
import { cx } from '../../ui/cx.ts';
import { Icon } from '../../ui/kit/Icon.tsx';
import type { Office } from './offices.ts';
import styles from './Offices.module.css';

/** One centre in a list, leading to its page. `about` is what the headings above don't say yet. */
export function CentreLink({
  o,
  about,
  far,
  picked = false,
}: {
  o: Office;
  about: readonly (string | undefined)[];
  /** How far away, in words. */
  far?: string;
  picked?: boolean;
}) {
  const more = [
    ...about,
    o.position === 'approximate' ? 'অবস্থান আনুমানিক' : '',
    o.position === 'unknown' ? 'অবস্থান জানা নেই' : '',
  ].filter(Boolean);
  return (
    <Link to={href.office(o.id)} className={cx(styles.row, picked && styles.picked)}>
      <span>
        <b lang="en">{o.name}</b>
        {more.length ? <small>{more.join(', ')}</small> : null}
      </span>
      {far ? <small className={styles.far}>{far}</small> : null}
      <Icon name="right" size={20} />
    </Link>
  );
}

import { Link } from 'react-router';
import { useAtlasIndex, type AtlasDistrict } from '../../api/index.ts';
import { bn } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { Icon } from '../../ui/kit/Icon.tsx';
import styles from './District.module.css';

/** What BRAC has here, by type. Each row opens the office list with that type chosen. */
export function TypeRows({ d }: { d: AtlasDistrict }) {
  const all = useAtlasIndex();
  const rows = (all?.atlas.point_types ?? [])
    .filter((t) => d.points_by_type[t.id])
    .sort(
      (a, b) =>
        Number(a.id === 'other') - Number(b.id === 'other') ||
        d.points_by_type[b.id]! - d.points_by_type[a.id]!,
    );
  return (
    <ul className={styles.types}>
      {rows.map((t) => (
        <li key={t.id}>
          <Link to={href.offices(d.slug)} state={{ type: t.id }}>
            <i aria-hidden="true" />
            <span>{t.name}</span>
            <b>{bn(d.points_by_type[t.id]!)}</b>
            <Icon name="right" size={20} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

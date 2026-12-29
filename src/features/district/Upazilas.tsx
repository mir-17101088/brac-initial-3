// Where in the district the centres are: every upazila with their number, each one a way in.
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { atlasQueries, useApiClient, type AtlasDistrict } from '../../api/index.ts';
import { bn } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { Fold } from '../../ui/kit/Fold.tsx';
import { AreaName } from './AreaName.tsx';
import { listAreas, type Counted } from './areas.ts';
import { useAreas } from './use-areas.ts';
import styles from './District.module.css';

/** So many rows stand open; a fold for only one or two more would not save anything. */
const OPEN = 8;

export function Upazilas({ d }: { d: AtlasDistrict }) {
  const own = useAreas().data?.of.get(d.id);
  const { data } = useQuery(atlasQueries.districtPoints(useApiClient(), d.id));
  const listed = useMemo(() => own && data && listAreas(own, data.items), [own, data]);
  if (!listed) return null;
  const { rows, cities, nowhere } = listed;
  const most = Math.max(1, ...[...rows, ...cities.flatMap((c) => c.rows)].map((x) => x.n));
  const open = rows.length > OPEN + 2 ? OPEN : rows.length;
  const list = (part: readonly Counted[]) => (
    <ul className={styles.areas}>
      {part.map(({ area, n }) => (
        <li key={area.id}>
          <Link to={href.upazila(d.slug, area.key)}>
            <span>
              <AreaName a={area} />
            </span>
            <i aria-hidden="true">
              <i style={{ width: `${(n / most) * 100}%` }} />
            </i>
            <b>{bn(n)}</b>
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-labelledby="where">
      <h2 id="where">কোন উপজেলায় কয়টি কেন্দ্র</h2>
      {list(rows.slice(0, open))}
      {open < rows.length ? (
        <Fold title={`আরও ${bn(rows.length - open)}টি উপজেলা`}>{list(rows.slice(open))}</Fold>
      ) : null}
      {cities.map((c) => (
        <Fold key={c.name} title={`${c.name}, ${bn(c.n)}টি কেন্দ্র`}>
          {list(c.rows)}
        </Fold>
      ))}
      <p className="small">
        প্রতিটি আলো একটি ব্র্যাক কেন্দ্র।
        {nowhere ? ` ${bn(nowhere)}টির জায়গা জানা নেই।` : ''}
      </p>
    </section>
  );
}

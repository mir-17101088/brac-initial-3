import { useQueries } from '@tanstack/react-query';
import { useMemo } from 'react';
import { atlasQueries, useApiClient, useAtlasIndex } from '../../api/index.ts';
import { useAtlas } from '../../ui/atlas/AtlasProvider.tsx';
import { CentreLink } from './CentreLink.tsx';
import { farText, nearest } from './near.ts';
import { useAreas } from './use-areas.ts';
import styles from './Offices.module.css';

/** The five centres nearest to a place, by name, with the distance in a straight line. */
export function Nearest({ x, y, not }: { x: number; y: number; not?: string }) {
  const { engine, lit } = useAtlas();
  const all = useAtlasIndex();
  const areas = useAreas().data;
  const api = useApiClient();
  const near = useMemo(
    () => (engine && lit ? nearest(engine.model.points, { x, y }, 5, not) : []),
    [engine, lit, x, y, not],
  );
  const found = useQueries({ queries: near.map(({ point }) => atlasQueries.point(api, point.id)) });
  if (!near.length || !all) return null;
  const kind = (id: string) => all.atlas.point_types.find((t) => t.id === id)?.name;
  return (
    <section aria-labelledby="near" className={styles.offices}>
      <h2 id="near">কাছের কেন্দ্র</h2>
      <ul>
        {near.map(({ point, km }, i) => {
          const o = found[i]?.data;
          const area = areas?.byId.get(o?.upazila_id ?? '');
          return (
            <li key={point.id}>
              {o ? (
                <CentreLink o={o} about={[kind(o.type), area?.name]} far={farText(km)} />
              ) : (
                <span className={styles.row} />
              )}
            </li>
          );
        })}
      </ul>
      <p className="small">দূরত্ব সোজা পথে মাপা।</p>
    </section>
  );
}

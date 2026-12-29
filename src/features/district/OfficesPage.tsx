// Every BRAC office of one district: by upazila, one type at a time, twenty rows to a page.
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import {
  atlasQueries,
  useApiClient,
  useAtlasIndex,
  useAtlasLost,
  type AtlasDistrict,
} from '../../api/index.ts';
import { bn, count } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { usePageChrome } from '../../lib/shell/index.ts';
import { useStage } from '../../ui/atlas/AtlasProvider.tsx';
import type { Scene } from '../../ui/atlas/types.ts';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Chips } from '../../ui/kit/Choice.tsx';
import { Coming } from '../../ui/kit/Coming.tsx';
import { Icon } from '../../ui/kit/Icon.tsx';
import { Title } from '../../ui/kit/Title.tsx';
import { AreaName } from './AreaName.tsx';
import { CentreLink } from './CentreLink.tsx';
import { filterOffices, groupOffices } from './offices.ts';
import { placeIn, type Area } from './areas.ts';
import { useAreas } from './use-areas.ts';
import styles from './Offices.module.css';

const PAGE = 20;
const OTHER = 'উপজেলা জানা নেই';
const NONE: ReadonlyMap<string, Area> = new Map();
/** Kept in the history entry, so that Back from an office finds the list as it was. */
interface Kept {
  type: string;
  text: string;
  limit: number;
}

export function OfficesPage() {
  const { slug = '' } = useParams();
  const all = useAtlasIndex();
  const d = all?.bySlug.get(slug);
  const lost = useAtlasLost();
  if (!all) return <Coming what="কেন্দ্রের তালিকা" up={href.map()} {...lost} />;
  if (!d) return <Title>এই নামে জেলা নেই</Title>;
  return <Offices key={d.id} d={d} />;
}

function Offices({ d }: { d: AtlasDistrict }) {
  const all = useAtlasIndex()!;
  const navigate = useNavigate();
  const { data, isError, refetch } = useQuery(atlasQueries.districtPoints(useApiClient(), d.id));
  const state = useLocation().state as Partial<Kept> | null;
  const kept: Kept = {
    type: state?.type ?? 'all',
    text: state?.text ?? '',
    limit: state?.limit ?? PAGE,
  };
  const keep = (next: Partial<Kept>) =>
    void navigate('.', { replace: true, preventScrollReset: true, state: { ...kept, ...next } });
  const [picked, setPicked] = useState<string>();
  const { data: areas, isError: nameless } = useAreas();
  const byId = areas?.byId ?? NONE;
  const own = areas?.of.get(d.id) ?? [];

  const { type, text, limit } = kept;
  const found = useMemo(
    () => filterOffices(data?.items ?? [], type, text, byId),
    [data, type, text, byId],
  );
  const groups = groupOffices(found, byId, limit, picked);
  const ids = useMemo(() => new Set(found.map((o) => o.id)), [found]);
  const names = new Map(all.atlas.point_types.map((t) => [t.id as string, t.name]));
  const listed = data ? found.length : type === 'all' ? d.point_total : d.points_by_type[type];
  const types = all.atlas.point_types.filter((t) => d.points_by_type[t.id]);

  const scene = useMemo<Scene>(
    () => ({
      only: [d.id],
      focus: d.id,
      quiet: true,
      dim: 0.03,
      haze: 0,
      base: 0.6,
      labels: 'none',
      points: (p) => p.district === d.id && (!data || ids.has(p.id)),
      ...(picked ? { pick: picked } : {}),
    }),
    [d.id, data, ids, picked],
  );
  useStage({
    size: 'band',
    scene,
    fit: [d.id],
    maxScale: 12,
    mode: 'tap',
    pad: () => ({ t: 4, b: 4 }),
    on: {
      points: true,
      tap: ({ point }) => {
        if (point && ids.has(point)) setPicked(point);
      },
    },
  });
  usePageChrome({ title: `${d.name}, কেন্দ্র`, up: href.district(d.slug) });

  return (
    <div className={cx(styles.offices, 'cards')}>
      <section>
        <Title>{d.name}</Title>
        <p className="count">
          <b className="num">{bn(listed ?? 0)}</b>
          <span>ব্র্যাক কেন্দ্র</span>
        </p>
        {d.point_total > PAGE ? (
          <label className={styles.filter}>
            <Icon name="search" size={20} />
            <span className="vh">কেন্দ্রের নাম, এলাকা বা কোড</span>
            <input
              type="text"
              inputMode="search"
              autoComplete="off"
              placeholder="কেন্দ্রের নাম, এলাকা বা কোড"
              value={text}
              onChange={(e) => keep({ text: e.target.value, limit: PAGE })}
            />
          </label>
        ) : null}
        {types.length > 1 ? (
          <Chips
            rail
            label="কেন্দ্রের ধরন"
            value={type}
            onChange={(t) => keep({ type: t, limit: PAGE })}
            options={[
              { id: 'all', label: 'সব' },
              ...types.map((t) => ({
                id: t.id,
                label: `${t.name} ${bn(d.points_by_type[t.id]!)}`,
              })),
            ]}
          />
        ) : null}
      </section>
      {!data || (!areas && !nameless) ? (
        <Coming what="এই জেলার কেন্দ্রের তালিকা" failed={isError} again={() => void refetch()} />
      ) : !found.length ? (
        <p className={styles.none}>এই নামে কেন্দ্র নেই।</p>
      ) : (
        <>
          {groups.map((g) => (
            <section
              key={g.rows[0]!.upazila_id ?? ''}
              aria-label={g.area?.name ?? (areas ? OTHER : undefined)}
            >
              {/* Without the list of upazilas nobody can say which one it is, so nothing is said. */}
              {areas ? (
                <h2>
                  {g.area ? (
                    <Link className={styles.area} to={href.upazila(d.slug, g.area.key)}>
                      <AreaName a={g.area} />
                    </Link>
                  ) : (
                    OTHER
                  )}{' '}
                  <small>{count(g.total)}</small>
                </h2>
              ) : null}
              <ul>
                {g.rows.map((o) => (
                  <li key={o.id}>
                    <CentreLink
                      o={o}
                      about={[
                        type === 'all' ? names.get(o.type) : undefined,
                        placeIn(o, own, d.name),
                      ]}
                      picked={o.id === picked}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {found.length > limit ? (
            <Button wide onClick={() => keep({ limit: limit + PAGE })}>
              আরও {count(Math.min(PAGE, found.length - limit))} দেখুন
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}

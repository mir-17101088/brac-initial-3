// One upazila, or one area of a city: its outline lit within the district, the way there, its
// centres by kind and what lies next to it.
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import {
  atlasQueries,
  useApiClient,
  useAtlasIndex,
  useAtlasLost,
  useMyDistrict,
  type AtlasDistrict,
} from '../../api/index.ts';
import { bn } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { usePageChrome } from '../../lib/shell/index.ts';
import { useLayers, useStage, type StageSpec } from '../../ui/atlas/AtlasProvider.tsx';
import type { Scene } from '../../ui/atlas/types.ts';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Chips } from '../../ui/kit/Choice.tsx';
import { Coming } from '../../ui/kit/Coming.tsx';
import { Title } from '../../ui/kit/Title.tsx';
import { AreaName } from './AreaName.tsx';
import { CentreLink } from './CentreLink.tsx';
import { middle } from './near.ts';
import { Nearest } from './Nearest.tsx';
import { placeIn, touching, type Area, type Areas } from './areas.ts';
import { roomy, useAreas, useOutlines } from './use-areas.ts';
import styles from './Offices.module.css';

const PAGE = 20;
/** Kept in the history entry, so that Back from a centre finds the list as it was. */
interface Kept {
  type: string;
  limit: number;
}
/** Only to ask which outline a finger is on. */
let probe: CanvasRenderingContext2D | null = null;

export function UpazilaPage() {
  const { slug = '', area = '' } = useParams();
  const all = useAtlasIndex();
  const lost = useAtlasLost();
  const { data: areas, isError, refetch } = useAreas();
  const d = all?.bySlug.get(slug);
  const a = d && areas?.of.get(d.id)?.find((x) => x.key === area || x.id === area);
  if (d && a && areas) return <Upazila key={a.id} d={d} a={a} areas={areas} />;
  if (!all || !areas)
    return (
      <Coming
        what="উপজেলার পাতা"
        up={d ? href.district(d.slug) : href.map()}
        failed={isError || lost.failed}
        again={() => {
          if (isError) void refetch();
          if (!all) lost.again();
        }}
      />
    );
  return (
    <>
      <Title>এই নামে উপজেলা নেই</Title>
      <Button kind="main" to={d ? href.district(d.slug) : href.find()}>
        {d ? `${d.name} জেলা দেখুন` : 'জেলা খুঁজুন'}
      </Button>
    </>
  );
}

function Upazila({ d, a, areas }: { d: AtlasDistrict; a: Area; areas: Areas }) {
  const api = useApiClient();
  const navigate = useNavigate();
  const all = useAtlasIndex()!;
  const mine = useMyDistrict();
  const { data, isError, refetch } = useQuery(atlasQueries.districtPoints(api, d.id));
  const pairs = useQuery(atlasQueries.touching()).data;
  const state = useLocation().state as Partial<Kept> | null;
  const kept: Kept = { type: state?.type ?? 'all', limit: state?.limit ?? PAGE };
  const keep = (next: Partial<Kept>) =>
    void navigate('.', { replace: true, preventScrollReset: true, state: { ...kept, ...next } });
  const [picked, setPicked] = useState<string>();

  const list = useMemo(() => areas.of.get(d.id) ?? [], [areas, d.id]);
  useLayers('base');

  const own = useMemo(() => (data?.items ?? []).filter((o) => o.upazila_id === a.id), [data, a.id]);
  const { type, limit } = kept;
  const found = useMemo(
    () =>
      own
        .filter((o) => type === 'all' || o.type === type)
        .sort(
          (x, y) =>
            Number(y.id === picked) - Number(x.id === picked) || x.name.localeCompare(y.name),
        ),
    [own, type, picked],
  );
  const ids = useMemo(() => new Set(found.map((o) => o.id)), [found]);

  const outlines = useOutlines(d.id);
  const here = outlines?.find((x) => x.id === a.id);
  const scene = useMemo<Scene>(
    () => ({
      only: [d.id],
      focus: d.id,
      quiet: true,
      dim: 0.03,
      haze: 0,
      base: 0.6,
      labels: 'upazila',
      upazilas: [a.id],
      // The other centres of the district stay as faint dots.
      ghost: true,
      points: (p) => p.district === d.id && ids.has(p.id),
      ...(picked ? { pick: picked } : {}),
    }),
    [d.id, a.id, ids, picked],
  );
  const fit: StageSpec['fit'] = here ? { box: roomy(here.box) } : [d.id];
  useStage({
    size: 'page',
    scene,
    fit,
    maxScale: 18,
    mode: 'tap',
    pad: () => ({ t: 8, b: 8 }),
    on: {
      points: true,
      tap: ({ point, x, y }) => {
        if (point && ids.has(point)) return setPicked(point);
        probe ??= document.createElement('canvas').getContext('2d');
        const at = outlines?.find((u) => probe?.isPointInPath(u.path, x, y));
        const next = at && at.id !== a.id && areas.byId.get(at.id);
        if (next) void navigate(href.upazila(d.slug, next.key));
      },
    },
  });
  usePageChrome({ title: a.name, up: href.district(d.slug) });

  const kinds = all.atlas.point_types.filter((t) => own.some((o) => o.type === t.id));
  const kind = new Map<string, string>(kinds.map((t) => [t.id, t.name]));
  const near = pairs ? touching(pairs, a.id, areas.byId) : [];
  const target = middle(own);
  return (
    <div className={cx(styles.offices, 'cards')}>
      <section>
        <Title>
          <AreaName a={a} />
        </Title>
        <p className="count">
          <b className="num">{data ? bn(own.length) : ' '}</b>
          <span>
            ব্র্যাক কেন্দ্র
            <br />
            {a.city ? `${a.city}র এলাকা` : `${d.name} জেলার উপজেলা`}
          </span>
        </p>
        {target ? (
          <div className={styles.way}>
            <Button kind="main" icon="route" wide to={href.route(from(mine, d), `o-${target.id}`)}>
              যাওয়ার পথ দেখুন
            </Button>
            <p className="small">
              মাঝামাঝি কেন্দ্র <span lang="en">{target.name}</span> পর্যন্ত
            </p>
          </div>
        ) : data && mine && mine.id !== d.id ? (
          <div className={styles.way}>
            <Button kind="main" icon="route" wide to={href.route(mine.slug, d.slug)}>
              জেলা শহরের পথ দেখুন
            </Button>
          </div>
        ) : null}
      </section>

      {!data ? (
        <Coming what="এই এলাকার কেন্দ্রের তালিকা" failed={isError} again={() => void refetch()} />
      ) : own.length ? (
        <section aria-labelledby="list">
          <h2 id="list">কেন্দ্রের তালিকা</h2>
          {kinds.length > 1 ? (
            <Chips
              rail
              label="কেন্দ্রের ধরন"
              value={type}
              onChange={(t) => keep({ type: t, limit: PAGE })}
              options={[
                { id: 'all', label: `সব ${bn(own.length)}` },
                ...kinds.map((t) => ({
                  id: t.id,
                  label: `${t.name} ${bn(own.filter((o) => o.type === t.id).length)}`,
                })),
              ]}
            />
          ) : (
            <p className="small">
              {own.length > 1 ? 'সবগুলো ' : ''}
              {kinds[0]?.name}
            </p>
          )}
          <ul>
            {found.slice(0, limit).map((o) => (
              <li key={o.id}>
                <CentreLink
                  o={o}
                  about={[
                    type === 'all' && kinds.length > 1 ? kind.get(o.type) : undefined,
                    placeIn(o, list, d.name),
                  ]}
                  picked={o.id === picked}
                />
              </li>
            ))}
          </ul>
          {found.length > limit ? (
            <Button wide onClick={() => keep({ limit: limit + PAGE })}>
              আরও {bn(Math.min(PAGE, found.length - limit))}টি দেখুন
            </Button>
          ) : null}
        </section>
      ) : (
        <>
          <section>
            <p>ব্র্যাকের তালিকায় এখানে কোনো কেন্দ্র নেই।</p>
          </section>
          {here ? <Nearest x={here.label[0]} y={here.label[1]} /> : null}
        </>
      )}

      {near.length ? (
        <section aria-labelledby="beside">
          <h2 id="beside">{a.city ? 'পাশের এলাকা' : 'পাশের উপজেলা'}</h2>
          <ul className={styles.beside}>
            {near.map((x) => {
              const other = all.byId.get(x.district_id);
              return other ? (
                <li key={x.id}>
                  <Link to={href.upazila(other.slug, x.key)}>
                    <span>
                      <AreaName a={x} />
                    </span>
                    {other.id === d.id ? null : <small>{other.name} জেলা</small>}
                  </Link>
                </li>
              ) : null;
            })}
          </ul>
        </section>
      ) : null}
      <Button kind="text" to={href.district(d.slug)}>
        {d.name} জেলা দেখুন
      </Button>
    </div>
  );
}

/** My own district when it is known, otherwise the town of the district itself. */
const from = (mine: AtlasDistrict | undefined, d: AtlasDistrict) => (mine ?? d).slug;

// One office: the way there first, then where it is and how far its position can be trusted, and
// what stands nearby.
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router';
import {
  atlasQueries,
  isApiError,
  useApiClient,
  useAtlasIndex,
  useAtlasLost,
  useMyDistrict,
  type AtlasDistrict,
} from '../../api/index.ts';
import { toBnDigits } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { remember } from '../../lib/recent.ts';
import { usePageChrome } from '../../lib/shell/index.ts';
import { useLayers, useStage, type StageSpec } from '../../ui/atlas/AtlasProvider.tsx';
import type { Scene } from '../../ui/atlas/types.ts';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Coming } from '../../ui/kit/Coming.tsx';
import { Title } from '../../ui/kit/Title.tsx';
import { AreaName } from './AreaName.tsx';
import { inCity, placeIn } from './areas.ts';
import { Nearest } from './Nearest.tsx';
import type { Office } from './offices.ts';
import { roomy, useAreas, useOutlines } from './use-areas.ts';
import styles from './Offices.module.css';

export function OfficePage() {
  const { id = '' } = useParams();
  const all = useAtlasIndex();
  const lost = useAtlasLost();
  const mine = useMyDistrict();
  const areas = useAreas().data;
  const { data: o, error, refetch } = useQuery(atlasQueries.point(useApiClient(), id));
  const d = o && all?.byId.get(o.district_id);
  const a = areas?.byId.get(o?.upazila_id ?? '');
  /** A pin only where the place is known; otherwise the upazila is lit, which is all we know. */
  const sure = o?.position === 'exact';
  const here = useOutlines(d?.id ?? '', !!d && !sure)?.find((x) => x.id === a?.id);

  const scene = useMemo<Scene>(
    () => ({
      only: d ? [d.id] : [],
      dim: 0.2,
      soft: 0.45,
      haze: 0,
      base: 1,
      ...(sure
        ? { pick: o.id, labels: 'named', named: d ? [d.id] : [] }
        : d && a
          ? { focus: d.id, quiet: true, labels: 'upazila', upazilas: [a.id] }
          : {}),
    }),
    [d, a, o, sure],
  );
  useLayers('base', 'travel');
  const fit: StageSpec['fit'] =
    o && sure
      ? { box: [o.x - 11, o.y - 11, o.x + 11, o.y + 11] }
      : here
        ? { box: roomy(here.box) }
        : d
          ? [d.id]
          : 'country';
  useStage({
    size: 'band',
    scene,
    fit,
    maxScale: 16,
    mode: 'tap',
  });
  usePageChrome({
    title: o?.name,
    up: d ? (a ? href.upazila(d.slug, a.key) : href.offices(d.slug)) : undefined,
  });
  useEffect(() => {
    if (o) remember({ to: href.office(o.id), name: o.name });
  }, [o]);

  if (isApiError(error) && error.code === 'not_found')
    return (
      <>
        <Title>কেন্দ্রটি পাওয়া যায়নি</Title>
        <Button kind="main" to={href.find()}>
          কেন্দ্র খুঁজুন
        </Button>
      </>
    );
  if (!o || !d || !all)
    return (
      <Coming
        what="এই কেন্দ্রের পাতা"
        up={href.map()}
        failed={!!error || lost.failed}
        again={() => {
          if (error) void refetch();
          if (!all) lost.again();
        }}
      />
    );

  const kind = all.atlas.point_types.find((t) => t.id === o.type)?.name ?? '';
  const place = areas ? placeIn(o, areas.of.get(d.id) ?? [], d.name) : '';
  return (
    <div className={cx(styles.office, 'cards')}>
      <section>
        <Title>
          <span lang="en">{o.name}</span>
        </Title>
        <p className="small">
          {[kind, a?.bangla ? a.name : '', d.name].filter(Boolean).join(', ')}
        </p>
        <Way o={o} d={d} mine={mine} />
        <dl className={styles.facts}>
          {o.address ? (
            <div>
              <dt>ঠিকানা</dt>
              <dd>{o.address}</dd>
            </div>
          ) : null}
          {place ? (
            <div>
              <dt>জায়গা</dt>
              <dd>{place}</dd>
            </div>
          ) : null}
          {a ? (
            <div>
              <dt>{a.city ? 'এলাকা' : 'উপজেলা'}</dt>
              <dd>
                <Link className={styles.to} to={href.upazila(d.slug, a.key)}>
                  <span className="link">
                    <AreaName a={a} />
                  </span>
                </Link>
              </dd>
            </div>
          ) : null}
          <div>
            <dt>জেলা</dt>
            <dd>
              <Link className={styles.to} to={href.district(d.slug)}>
                <span className="link">{d.name}</span>
              </Link>
            </dd>
          </div>
          {o.code ? (
            <div>
              <dt>কোড</dt>
              <dd>{toBnDigits(o.code)}</dd>
            </div>
          ) : null}
        </dl>
        <p className="small">{o.address ? '' : 'ঠিকানা, '}ফোন, খোলার সময় ও ছবি: তথ্য আসছে</p>
        <Button
          kind="text"
          to={href.contribute(d.slug)}
          state={{ centre: { id: o.id, name: o.name, code: o.code } }}
        >
          ভুল আছে? জানান
        </Button>
      </section>
      {o.position === 'exact' ? <Nearest x={o.x} y={o.y} not={o.id} /> : null}
    </div>
  );
}

/**
 * From my own district, or from the district's town while nobody knows where I am: a journey is on
 * the screen after one tap, and its start can be changed there. Where the position is a guess, a
 * line to it would be a wrong promise.
 */
function Way({ o, d, mine }: { o: Office; d: AtlasDistrict; mine: AtlasDistrict | undefined }) {
  const start = mine ?? d;
  const maps = 'https://www.google.com/maps/';
  if (o.position === 'exact')
    return (
      <div className={styles.way}>
        <Button kind="main" icon="route" wide to={href.route(start.slug, `o-${o.id}`)}>
          {start.name} থেকে পথ দেখুন
        </Button>
        <Button wide to={`${maps}dir/?api=1&destination=${o.lat}%2C${o.lon}`}>
          গুগল ম্যাপে পথ দেখুন
        </Button>
      </div>
    );
  const words = [/brac/i.test(o.name) ? '' : 'BRAC', o.name, d.name_en].filter(Boolean).join(' ');
  return (
    <div className={styles.way}>
      <p className={styles.note}>
        {o.upazila_id
          ? `ঠিক জায়গা জানা নেই, মানচিত্রে ${inCity(o.upazila_id) ? 'এলাকাটি' : 'উপজেলাটি'} দেখানো হলো। যাওয়ার আগে ঠিকানা জেনে নিন।`
          : 'কোন উপজেলায়, তা জানা নেই। যাওয়ার আগে ঠিকানা জেনে নিন।'}
      </p>
      <Button kind="main" wide to={`${maps}search/?api=1&query=${encodeURIComponent(words)}`}>
        গুগল ম্যাপে নাম দিয়ে খুঁজুন
      </Button>
      {start.id === d.id ? null : (
        <Button icon="route" wide to={href.route(start.slug, d.slug)}>
          {d.name} শহরের পথ দেখুন
        </Button>
      )}
    </div>
  );
}

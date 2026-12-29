// One district: its photo inside its own outline, evening, its lights, then one group of facts at
// a time. The five groups hold BRAC's 15 sections for all 64 districts. Each section is BRAC's text, or
// what maps, lists and public sources say (Known.tsx), or named in the group's line-up (Soon.tsx).
import { useQuery } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  atlasQueries,
  useApiClient,
  useAtlasIndex,
  useAtlasLost,
  useMyDistrict,
  useVisits,
  visitRequest,
  type AtlasDistrict,
  type Schema,
} from '../../api/index.ts';
import { useWithAccount } from '../../auth/index.ts';
import { bn } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { remember } from '../../lib/recent.ts';
import { usePageChrome, useReturning } from '../../lib/shell/index.ts';
import { useSwipe } from '../../lib/use-swipe.ts';
import { useWide } from '../../lib/use-wide.ts';
import { useAtlas, useLayers, useStage } from '../../ui/atlas/AtlasProvider.tsx';
import { Stamp } from '../../ui/atlas/Stamp.tsx';
import type { Scene } from '../../ui/atlas/types.ts';
import { useDistrictOnMap } from '../../ui/atlas/use-district.ts';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Coming } from '../../ui/kit/Coming.tsx';
import { Icon } from '../../ui/kit/Icon.tsx';
import { Title } from '../../ui/kit/Title.tsx';
import { toast } from '../../ui/kit/Toast.tsx';
import { About } from './About.tsx';
import { Brac } from './Brac.tsx';
import { Context } from './Context.tsx';
import { aboutDistrict, placeFor } from './facts.ts';
import { useAreas } from './use-areas.ts';
import { useDusk } from './use-dusk.ts';
import { Visit } from './Visit.tsx';
import { wayTo } from './way.ts';
import { Yours } from './Yours.tsx';
import styles from './District.module.css';

export type Guide = Schema<'DistrictGuide'>;

const GROUPS = [
  { id: 'about', name: 'পরিচিতি', title: 'জেলা পরিচিতি' },
  { id: 'brac', name: 'ব্র্যাক', title: 'ব্র্যাক এই জেলায়' },
  { id: 'context', name: 'প্রেক্ষাপট', title: 'প্রেক্ষাপট' },
  { id: 'visit', name: 'যাওয়ার আগে', title: 'যাওয়ার আগে' },
  { id: 'you', name: 'আপনার অংশ', title: 'আপনার অংশ' },
] as const;
type GroupId = (typeof GROUPS)[number]['id'];

export function DistrictPage() {
  const { slug = '', group } = useParams();
  const all = useAtlasIndex();
  const lost = useAtlasLost();
  if (!all) return <Coming what="জেলার পাতা" up={href.map()} {...lost} />;
  const d = all.bySlug.get(slug);
  if (!d)
    return (
      <>
        <Title>এই নামে জেলা নেই</Title>
        <Button kind="main" to={href.find()}>
          জেলা খুঁজুন
        </Button>
      </>
    );
  return (
    <District
      key={d.id}
      d={d}
      group={GROUPS.find((g) => g.id === group)?.id ?? 'about'}
      asked={!!group}
    />
  );
}

function District({ d, group, asked }: { d: AtlasDistrict; group: GroupId; asked: boolean }) {
  const api = useApiClient();
  const navigate = useNavigate();
  const all = useAtlasIndex()!;
  const mine = useMyDistrict();
  const wide = useWide();
  const visits = useVisits();
  const been = !!visits.seen?.has(d.id);
  const own = visits.home === d.id;
  const [stamped, setStamped] = useState(false);
  // The fine river banks wait until the map has landed here: reading them takes a slow phone a while.
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setLanded(true), 2600);
    return () => window.clearTimeout(timer);
  }, []);
  useLayers(...(landed ? (['base'] as const) : []));
  const { lit, engine } = useAtlas();
  const guide = useQuery({ ...atlasQueries.guide(api, d.id), enabled: d.has_guide });
  const known = useQuery({ ...atlasQueries.place(d.id), enabled: !d.has_guide });
  const place = known.data;
  const shape = useQuery(atlasQueries.shape(api, d.id));
  const list = useAreas().data?.of.get(d.id);
  const names = useMemo(() => list && new Map(list.map((a) => [a.id, a.name])), [list]);
  const said = useMemo(() => {
    if (d.has_guide) return undefined;
    const own = list?.filter((a) => !a.city) ?? [];
    // A name that is still missing: half a list is no answer.
    const whole = own.every((a) => a.bangla);
    return aboutDistrict(
      d,
      all.atlas,
      whole ? own.map((a) => a.name) : [],
      lit && engine ? engine.model.points : [],
    );
  }, [d, all, list, lit, engine]);
  useDistrictOnMap(d.id, shape.data, names, d.picture?.src);
  const dusk = useDusk(d, lit);
  /** The hazard whose upazilas are shown. */
  const [hazard, setHazard] = useState(0);

  const risk = guide.data?.risk?.hazards[hazard];
  const showRisk = wide && group === 'context' && !!risk;
  const on = dusk.on;
  const scene = useMemo<Scene>(
    () => ({
      only: [d.id],
      focus: d.id,
      quiet: true,
      dim: d.picture ? 0 : 0.04,
      haze: 0,
      base: 0.3,
      labels: showRisk ? 'upazila' : 'none',
      photo: 0,
      // Over its photo it stands alone; without one its rivers and neighbours stay faintly there.
      alone: d.picture ? 1 : 0.7,
      points: (p) => p.district === d.id && (!on || on.has(p.type)) && !showRisk,
      upazilas: showRisk ? risk.upazila_ids : [],
    }),
    [d, on, showRisk, risk],
  );
  useStage({
    size: 'page',
    photo: d.picture?.src,
    scene,
    fit: [d.id],
    maxScale: 9,
    mode: 'tap',
    pad: () => ({ t: 8, b: 6 }),
    on: { tap: dusk.skip },
  });
  usePageChrome({ title: d.name });
  useEffect(() => remember({ to: href.district(d.slug), name: d.name, mark: d.mark }), [d]);

  const top = useRef<HTMLDivElement>(null);
  /** The next change of group should move the page. */
  const returning = useReturning();
  const jump = useRef(asked && !returning);
  const at = GROUPS.findIndex((g) => g.id === group);
  /** The side the new group enters from: 1 is the right. */
  const [side, setSide] = useState(0);
  const open = (id: GroupId) => {
    if (id === group) toBar();
    setSide(Math.sign(GROUPS.findIndex((g) => g.id === id) - at));
    jump.current = true;
    void navigate(href.district(d.slug, id), { replace: true, preventScrollReset: true });
  };
  /** The name bar of the groups goes to the top of the screen. */
  const toBar = () => {
    if (top.current)
      window.scrollTo(
        0,
        // The bar has 16px of air above it and sticks at 64, or 72 on a computer.
        top.current.getBoundingClientRect().top + window.scrollY + 16 - (wide ? 72 : 64),
      );
  };
  // After a switch, or when the page was opened on a group (the emergency link does this).
  const ready = !!guide.data || !d.has_guide;
  useLayoutEffect(() => {
    if (!ready || !jump.current) return;
    jump.current = false;
    toBar();
    // Only when the group changes or the text arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, group]);

  const block = useRef<HTMLElement>(null);
  useSwipe(
    block,
    (dir) => {
      const to = GROUPS[at + dir];
      if (to) open(to.id);
    },
    !wide,
  );

  const withAccount = useWithAccount();
  const stamp = (to: boolean) => {
    visits.set(d.id, to);
    setStamped(to);
    if (!to) return;
    toast(`${d.name} জেলার সিল জমা হলো`);
    const place = engine?.model.district(d.id);
    if (place && window.scrollY < 200) engine?.burst(place.label[0], place.label[1]);
  };
  // The stamp shows once somebody is signed in, never before it can be kept.
  const mark = (to: boolean) =>
    withAccount(
      'visit',
      () => stamp(to),
      () => (to ? visitRequest(d.id) : null),
    );
  const next = GROUPS[at + 1];
  const g = guide.data;
  const yours = <Yours d={d} been={been} own={own} fresh={stamped} />;

  return (
    <div className={styles.district}>
      {been ? (
        <span className={styles.onStage}>
          <Stamp mark={d.mark} size={52} fresh={stamped} />
        </span>
      ) : null}
      <section className="card">
        <div className={styles.name}>
          <Title>{d.name}</Title>
          {g?.draft ? <p className={styles.draft}>খসড়া, যাচাই বাকি</p> : null}
        </div>
        <p className="count">
          <b className="num">{bn(d.point_total)}</b>
          <span>
            ব্র্যাক কেন্দ্র <br />
            {placeFor(d, all.division.get(d.division_id), list?.filter((a) => !a.city).length)}
          </span>
        </p>

        <div className={styles.actions}>
          <Link to={href.offices(d.slug)} className={styles.first}>
            <Icon name="building" />
            কেন্দ্র
          </Link>
          <Link to={wayTo(d, mine).to}>
            <Icon name="route" />
            পথ
          </Link>
          <button type="button" onClick={() => open('visit')}>
            <Icon name="phone" />
            জরুরি
          </button>
          {own ? null : (
            <button
              type="button"
              aria-pressed={been}
              className={cx(been && styles.been)}
              onClick={() => mark(!been)}
            >
              <Icon name={been ? 'check' : 'foot'} />
              গিয়েছি
            </button>
          )}
        </div>
        {/* It arrives a moment later than the rest, so nothing to press stands below it. */}
        {(g ?? said)?.line ? <p className={styles.line}>{(g ?? said)?.line}</p> : null}
      </section>

      {g || said ? (
        <>
          <div ref={top} />
          <nav className={styles.groups} aria-label="পাতার অংশ">
            {GROUPS.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-current={x.id === group ? 'true' : undefined}
                onClick={() => open(x.id)}
              >
                {x.name}
              </button>
            ))}
          </nav>
          <div className={styles.clip}>
            <section
              key={group}
              ref={block}
              className={cx(
                styles.group,
                'cards',
                side > 0 && styles.fromRight,
                side < 0 && styles.fromLeft,
              )}
              aria-labelledby="group"
            >
              <h2 id="group" className="vh">
                {GROUPS.find((x) => x.id === group)?.title}
              </h2>
              {/* Without these facts the page would say that they are still missing. */}
              {known.isError && (group === 'about' || group === 'context' || group === 'visit') ? (
                <Coming what="জেলার বাকি তথ্য" failed again={() => void known.refetch()} />
              ) : null}
              {group === 'about' ? <About d={d} g={g} place={place} mine={mine} /> : null}
              {group === 'brac' ? <Brac d={d} g={g} said={said?.facts ?? []} wide={wide} /> : null}
              {group === 'context' ? (
                <Context
                  d={d}
                  g={g}
                  place={place}
                  hazard={hazard}
                  onHazard={setHazard}
                  wide={wide}
                />
              ) : null}
              {group === 'visit' ? <Visit d={d} g={g} place={place} mine={mine} /> : null}
              {group === 'you' ? yours : null}
              {next ? (
                <button
                  type="button"
                  className={cx(styles.next, 'card')}
                  onClick={() => open(next.id)}
                >
                  <span>
                    এরপর: <b>{next.title}</b>
                  </span>
                  <Icon name="right" size={22} />
                </button>
              ) : null}
            </section>
          </div>
        </>
      ) : (
        <Coming what="এই জেলার লেখা" failed={guide.isError} again={() => void guide.refetch()} />
      )}
      <span className="vh" aria-live="polite">
        {dusk.on ? '' : `${bn(d.point_total)}টি কেন্দ্রের আলো জ্বলেছে`}
      </span>
    </div>
  );
}

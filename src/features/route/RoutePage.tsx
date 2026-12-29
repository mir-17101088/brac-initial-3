// A small journey between any two districts or offices: the real line draws itself, a vehicle
// runs it, districts light up as it enters and BRAC's offices by the road are counted.
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  NavigationType,
  useLocation,
  useNavigate,
  useNavigationType,
  useParams,
} from 'react-router';
import {
  atlasQueries,
  useAtlasIndex,
  useMyDistrict,
  useVisits,
  type AtlasDistrict,
} from '../../api/index.ts';
import { bn, count } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { isPlan, KM_PER_UNIT, type Mode } from '../../lib/travel/index.ts';
import { useAtlas, useLayers, useStage } from '../../ui/atlas/AtlasProvider.tsx';
import { MapButtons } from '../../ui/atlas/MapButtons.tsx';
import { MapCredit } from '../../ui/atlas/MapCredit.tsx';
import type { Scene } from '../../ui/atlas/types.ts';
import { usePeek } from '../../ui/atlas/usePeek.ts';
import { cx } from '../../ui/cx.ts';
import { Coming } from '../../ui/kit/Coming.tsx';
import { Segments } from '../../ui/kit/Choice.tsx';
import { Icon, type IconName } from '../../ui/kit/Icon.tsx';
import { Details } from './Details.tsx';
import { Beside, Chosen, Offices } from './Offices.tsx';
import { changes, hoursText } from './journey.ts';
import { NoWay } from './NoWay.tsx';
import { Picker } from './Picker.tsx';
import { useEnd, useLostEnd } from './places.ts';
import { MODES, useJourney, usePlans, type Passed } from './use-journey.ts';
import styles from './Route.module.css';

const MODE: Record<Mode, { name: string; icon: IconName }> = {
  road: { name: 'সড়ক', icon: 'bus' },
  rail: { name: 'রেল', icon: 'train' },
  river: { name: 'নদী', icon: 'ferry' },
};
const HOW: Record<Mode, string> = {
  road: 'গড় গতি ধরে হিসাব, যানজট ধরা হয়নি।',
  rail: 'গড় গতি ধরে হিসাব, দেরি ধরা হয়নি।',
  river: 'গড় গতি ধরে হিসাব। কোন লঞ্চ চলছে, ঘাটে জেনে নিন।',
};
type Side = 'from' | 'to';
interface Step {
  pick?: Side;
  office?: string | undefined;
  /** This entry was made by opening the office's card: closing it is going back. */
  card?: boolean;
  type?: string | undefined;
  shown?: number;
  /** Train or launch as near as it goes, the road for the rest. */
  part?: boolean;
  /** Offices too close to the chosen one to be told apart by a finger. */
  beside?: readonly string[] | undefined;
}
/** The trip that ran last; gone after a reload, when it may run again. */
let played = '';
/** A longer road takes a little longer to draw, within reason. */
const runTime = (km: number) => Math.min(5200, Math.max(2600, 1800 + km * 9));

export function RoutePage() {
  const params = useParams();
  const mode: Mode = params.mode === 'rail' || params.mode === 'river' ? params.mode : 'road';
  const navigate = useNavigate();
  const all = useAtlasIndex();
  const mine = useMyDistrict();
  const { engine } = useAtlas();
  const network = useQuery(atlasQueries.network());
  const net = network.data;
  const from = useEnd(params.from ?? mine?.slug, net);
  const to = useEnd(params.to, net);
  const lost = [useLostEnd(params.from), useLostEnd(params.to)].filter((end) => end.failed);
  // The picker is a step of its own in the history, so that Back closes it.
  // So are the chosen office and the open part of the list: a visit to its page comes back to them.
  const step = (useLocation().state ?? {}) as Step;
  const picking = step.pick;
  const keep = (next: Step) =>
    void navigate('.', { replace: true, preventScrollReset: true, state: { ...step, ...next } });
  /** The first card is a step in the history, the next ones take its place. */
  const show = (next: Step) =>
    step.office
      ? keep(next)
      : void navigate('.', { preventScrollReset: true, state: { ...step, ...next, card: true } });
  const hide = () =>
    step.card ? void navigate(-1) : keep({ office: undefined, beside: undefined });
  const [panel, peek] = usePeek();
  const [passedBy, setPassedBy] = useState(1);

  const plans = usePlans(net, from, to, mode);
  const trip = `${from?.key} ${to?.key}`;
  /** The trip for which the ferry was chosen over the bridge. */
  const [ferryFor, setFerryFor] = useState('');
  const bridge = mode === 'road' ? plans.bridge : null;
  const byFerry = !!bridge?.ferry && ferryFor === trip;
  const part = step.part ? plans.part?.[mode] : null;
  const plan = byFerry ? bridge.ferry : (part ?? plans[mode]);
  const journey = useJourney(plan, byFerry ? `${trip} ferry` : part ? `${trip} part` : trip);
  const route = journey?.view;
  const office = journey?.offices.find((o) => o.id === step.office);

  const go = (a: string | undefined, b: string | undefined, m: Mode = mode) =>
    void navigate(href.route(a, b, b && m !== 'road' ? m : undefined), {
      replace: true,
      preventScrollReset: true,
    });
  const pick = (side: Side) => void navigate('.', { state: { pick: side } });
  const choose = (side: Side, key: string) =>
    side === 'from' ? go(key, to?.key) : go(from?.key ?? mine?.slug, key);

  const scene = useMemo<Scene>(() => {
    const pins = [
      ...(from ? [{ ...from.place, kind: 'from' as const, label: from.name }] : []),
      ...(to ? [{ ...to.place, kind: 'to' as const, label: to.name }] : []),
    ];
    return {
      base: 1,
      net: mode,
      soft: route ? 0.16 : 0.5,
      haze: 0,
      labels: 'named',
      named:
        route?.districts
          ?.map((d) => d.id)
          .filter((id) => id !== from?.district.id && id !== to?.district.id) ?? [],
      pins,
      ...(route ? { route } : {}),
      ...(office ? { pick: office.id } : {}),
    };
  }, [route, from, to, mode, office]);
  const fit = useMemo(() => {
    if (!from || !to) return 'country' as const;
    const line = route?.line ?? [from.place.x, from.place.y, to.place.x, to.place.y];
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < line.length; i += 2) {
      x0 = Math.min(x0, line[i]!);
      x1 = Math.max(x1, line[i]!);
      y0 = Math.min(y0, line[i + 1]!);
      y1 = Math.max(y1, line[i + 1]!);
    }
    return { box: [x0 - 4, y0 - 4, x1 + 4, y1 + 4] as const };
  }, [route, from, to]);

  useLayers('base', 'travel');
  useStage({
    size: picking ? 'off' : 'full',
    peek,
    scene,
    fit,
    // Room on the right for the zoom buttons, so that they never cover an end of the trip.
    pad: (_w, _h, wide) => (to ? { t: 34, b: wide ? 20 : 34, l: 26, r: wide ? 60 : 56 } : {}),
    maxScale: 14,
    mode: 'full',
    on: {
      points: !!route,
      tap: ({ district, point }) => {
        if (route) {
          const at = journey?.offices.find((o) => o.id === point);
          if (!at) return;
          const px = (o: Passed) => Math.hypot(o.x - at.x, o.y - at.y) * (engine?.scale ?? 1);
          const beside = journey.offices.filter((o) => o !== at && px(o) < 14).slice(0, 8);
          return show({ office: at.id, beside: beside.map((o) => o.id) });
        }
        const d = district && all?.byId.get(district);
        if (d && !to && d.slug !== from?.key) choose('to', d.slug);
      },
    },
  });

  const back = useRef(useNavigationType() === NavigationType.Pop);
  const runKey = route?.key;
  const km = plan && isPlan(plan) ? plan.km : 0;
  useEffect(() => {
    if (!runKey || !engine) return;
    // Back from an office's page: the trip was already seen, so show it finished.
    if (back.current && played === runKey) engine.skip();
    else engine.play(runTime(km), setPassedBy, 750);
    back.current = false;
    played = runKey;
  }, [engine, runKey, km]);

  if (picking)
    return (
      <Picker
        side={picking}
        onPick={(key) => choose(picking, key)}
        current={picking === 'from' ? to?.key : from?.key}
      />
    );

  const offices = journey?.marks.filter((at) => at <= passedBy).length ?? 0;
  return (
    <div className={styles.route}>
      <MapButtons />
      <MapCredit />
      <div ref={panel}>
        <h1 className="vh">পথ</h1>
        <div className={cx(styles.ends, to && styles.both)}>
          <button type="button" onClick={() => pick('from')}>
            <small>কোথা থেকে</small>
            <span>
              {from
                ? from.name
                : from === null
                  ? 'জায়গাটি পাওয়া যায়নি'
                  : 'জেলা বা কেন্দ্র বেছে নিন'}
            </span>
          </button>
          <button type="button" onClick={() => pick('to')} className={cx(!to && styles.empty)}>
            <small>কোথায় যাবেন</small>
            <span>
              {to ? to.name : to === null ? 'জায়গাটি পাওয়া যায়নি' : 'জেলা বা কেন্দ্র বেছে নিন'}
            </span>
          </button>
          {to ? (
            <button
              type="button"
              className={styles.swap}
              aria-label="উল্টো পথ দেখুন"
              onClick={() => go(to.key, from?.key)}
            >
              <Icon name="swap" size={22} />
            </button>
          ) : null}
        </div>
        {/* With an office open, the map needs the room more than the choice of ways. */}
        {office ? null : (
          <Segments
            label="কীভাবে যাবেন"
            value={mode}
            onChange={(m) => go(from?.key ?? params.from, to?.key ?? params.to, m)}
            options={MODES.map((m) => {
              const p = m === mode && part ? part : plans[m];
              return {
                id: m,
                icon: MODE[m].icon,
                label: (
                  <span className={styles.mode}>
                    {MODE[m].name}
                    {p ? <small>{isPlan(p) ? `~${bn(p.km)} কিমি` : 'পথ নেই'}</small> : null}
                  </span>
                ),
              };
            })}
          />
        )}
        {network.isError ? (
          <div className={styles.answer}>
            <Coming what="পথের মানচিত্র" failed again={() => void network.refetch()} />
          </div>
        ) : lost.length ? (
          <div className={styles.answer}>
            <Coming
              what="এই কেন্দ্রের তথ্য"
              failed
              again={() => lost.forEach((end) => end.again())}
            />
          </div>
        ) : from === null || to === null ? (
          <p className={styles.answer}>জায়গাটি পাওয়া যায়নি, আবার বেছে নিন।</p>
        ) : !to ? (
          <Ideas from={from?.district} towns={net?.towns} onPick={(slug) => choose('to', slug)} />
        ) : office && plan && isPlan(plan) ? (
          <>
            <Chosen office={office} from={from?.key} onClose={hide} />
            <Beside
              offices={journey!.offices.filter((o) => step.beside?.includes(o.id))}
              onPick={(id) =>
                keep({
                  office: id,
                  beside: [office.id, ...(step.beside ?? []).filter((b) => b !== id)],
                })
              }
            />
          </>
        ) : plan && isPlan(plan) ? (
          <div className={styles.answer} aria-live="polite">
            <p className="count">
              <b className="num">~{bn(plan.km)}</b>
              <span>
                কিমি <br />
                <strong>{hoursText(plan.hours)}</strong>
              </span>
            </p>
            <div className={styles.counter}>
              <p>
                এই পথে <b>{count(offices)}</b> ব্র্যাক কেন্দ্র
              </p>
              <button type="button" onClick={() => engine?.play(runTime(km), setPassedBy)}>
                <Icon name="replay" size={20} />
                আবার চালান
              </button>
            </div>
            <p className="small">
              {part && to ? `${changes(part, to.name)}। ` : ''}
              {byFerry ? 'ফেরি হয়ে। ' : bridge ? `${bridge.name} হয়ে। ` : ''}
              {HOW[mode]}
            </p>
          </div>
        ) : plan && from && to && net ? (
          <NoWay
            plan={plan}
            plans={plans}
            mode={mode}
            from={from}
            to={to}
            net={net}
            onMode={(m) => go(from.key, to.key, m)}
            // A step in the history: Back returns to the choice of ways.
            onPart={() => void navigate('.', { state: { part: true } satisfies Step })}
          />
        ) : (
          <p className={styles.answer}>পথ খুঁজছি</p>
        )}
      </div>
      {journey && from && to ? (
        <Details
          journey={journey}
          offices={
            <Offices
              offices={journey.offices}
              type={step.type}
              shown={step.shown ?? 20}
              picked={office?.id}
              onType={(type) => keep({ type, shown: 20 })}
              onMore={(shown) => keep({ shown })}
              onPick={(id) => {
                show({ office: id, beside: undefined });
                window.scrollTo(0, 0);
              }}
            />
          }
          from={from}
          to={to}
          bridge={bridge ?? null}
          byFerry={byFerry}
          onSwitch={() => {
            setFerryFor(byFerry ? '' : trip);
            window.scrollTo(0, 0);
          }}
        />
      ) : null}
    </div>
  );
}

/** Three places to start with: the capital, the nearest and the farthest I haven't seen. */
function Ideas({
  from,
  towns,
  onPick,
}: {
  from: AtlasDistrict | undefined;
  towns: Record<string, [number, number]> | undefined;
  onPick: (slug: string) => void;
}) {
  const all = useAtlasIndex();
  const { seen } = useVisits();
  if (!all || !towns) return <p className={styles.answer}>মানচিত্র আসছে</p>;
  if (!from) return null; // the two buttons above ask for it
  const here = towns[from.id];
  const far = (d: AtlasDistrict) => {
    const there = towns[d.id];
    return here && there ? Math.hypot(here[0] - there[0], here[1] - there[1]) * KM_PER_UNIT : 0;
  };
  const rest = all.atlas.districts
    .filter((d) => d.id !== from.id && d.slug !== 'dhaka' && !seen?.has(d.id))
    .sort((a, b) => far(a) - far(b));
  const dhaka = from.slug === 'dhaka' ? undefined : all.bySlug.get('dhaka');
  const ideas = [
    dhaka && { d: dhaka, note: '' },
    rest[0] && { d: rest[0], note: 'কাছের, এখনো যাননি' },
    rest.length > 1 && { d: rest[rest.length - 1]!, note: 'সবচেয়ে দূরের' },
  ].filter((x): x is { d: AtlasDistrict; note: string } => !!x);
  return (
    <ul className={styles.ideas}>
      {ideas.map(({ d, note }) => (
        <li key={d.id}>
          <button type="button" onClick={() => onPick(d.slug)}>
            {d.name}
            {note ? <small>{note}</small> : <small>রাজধানী</small>}
          </button>
        </li>
      ))}
    </ul>
  );
}

// Plans the trip in all three ways, the chosen one first, and describes it for the map.
import { useEffect, useMemo, useState } from 'react';
import {
  bridgeOn,
  isPlan,
  partTrip,
  planTrip,
  type Bridge,
  type Mode,
  type Network,
  type NoPlan,
  type Plan,
} from '../../lib/travel/index.ts';
import { useAtlas } from '../../ui/atlas/AtlasProvider.tsx';
import type { RouteView } from '../../ui/atlas/types.ts';
import { crossed, passed } from './journey.ts';
import type { End } from './places.ts';

export const MODES: readonly Mode[] = ['road', 'rail', 'river'];
export interface Plans extends Partial<Record<Mode, Plan | NoPlan>> {
  /** The great bridge the road trip crosses, with the ferry that could replace it. */
  bridge?: Bridge | null;
  /** Where train or launch doesn't serve both ends: as near as it goes, then the road. */
  part?: Partial<Record<Mode, Plan | null>>;
}
type Step = Mode | 'bridge' | 'part';

interface Done {
  from?: End;
  to?: End;
  plans: Plans;
}
/** Kept after the page closes: Back finds the same trip at once, at its full height. */
let last: Done = { plans: {} };

export function usePlans(
  net: Network | undefined,
  from: End | null | undefined,
  to: End | null | undefined,
  mode: Mode,
): Plans {
  const [done, setDone] = useState<Done>(() => last);
  useEffect(() => {
    last = done;
  }, [done]);
  const fresh = !!from && !!to && done.from?.key === from.key && done.to?.key === to.key;
  const plans: Plans = fresh ? done.plans : {};
  const asked = plans[mode];
  /** No way by this means: the other ways are what the page is waiting for. */
  const stuck = mode !== 'road' && !!asked && !isPlan(asked);
  const steps: readonly Step[] = stuck
    ? ['road', ...MODES, 'part', 'bridge']
    : [mode, 'road', 'bridge', ...MODES];
  const missing = steps.find((s) => (s === 'part' ? plans.part?.[mode] : plans[s]) === undefined);
  const { road } = plans;
  useEffect(() => {
    if (!net || !from || !to || !missing) return;
    // One at a time, between frames: a long road can take a moment on an old phone.
    const timer = window.setTimeout(
      () => {
        const byRoad = road && isPlan(road) ? road : null;
        const found =
          missing === 'bridge'
            ? byRoad && bridgeOn(net, byRoad, from.place, to.place)
            : missing === 'part'
              ? byRoad && mode !== 'road' && partTrip(net, mode, from.place, to.place, byRoad)
              : planTrip(net, missing, from.place, to.place);
        setDone((d) => {
          const old = d.from?.key === from.key && d.to?.key === to.key ? d.plans : {};
          const add = missing === 'part' ? { ...old.part, [mode]: found || null } : found;
          return { from, to, plans: { ...old, [missing]: add } };
        });
      },
      missing === mode || stuck ? 40 : 300,
    );
    return () => window.clearTimeout(timer);
    // `from` and `to` are new objects on every render; their keys say whether they changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [net, from?.key, to?.key, missing, mode, road, stuck]);
  return plans;
}

/** An office beside the line, in travel order. */
export interface Passed {
  id: string;
  type: string;
  district: string;
  /** From the start of the trip. */
  km: number;
  /** From the line. */
  off: number;
  /** In map units. */
  x: number;
  y: number;
}
export interface Journey {
  plan: Plan;
  view: RouteView;
  /** Offices passed, by type. */
  types: ReadonlyMap<string, number>;
  /** Shares of the way at which an office is passed, in order: the counter climbs through these. */
  marks: readonly number[];
  offices: readonly Passed[];
  /** Offices passed in each district. */
  perDistrict: ReadonlyMap<string, number>;
}

/** Offices this close to the line count as "on the way", in km. */
export const NEAR_KM = 2;

export function useJourney(plan: Plan | NoPlan | undefined, key: string): Journey | null {
  const { engine, lit } = useAtlas();
  return useMemo(() => {
    if (!plan || !isPlan(plan) || !engine || !lit) return null;
    const model = engine.model;
    const ctx = document.createElement('canvas').getContext('2d')!;
    const exact = model.points.filter((p) => !p.approx);
    const met = passed(plan.line, exact, NEAR_KM);
    const types = new Map<string, number>();
    const perDistrict = new Map<string, number>();
    const add = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
    met.forEach(({ i }) => {
      add(types, exact[i]!.type);
      add(perDistrict, exact[i]!.district);
    });
    return {
      plan,
      types,
      perDistrict,
      marks: met.map((m) => m.at),
      offices: met.map((m) => {
        const { id, type, district, x, y } = exact[m.i]!;
        return { id, type, district, x, y, km: m.at * plan.km, off: m.off };
      }),
      view: {
        key: `${key} ${plan.mode}`,
        line: plan.line,
        parts: plan.legs.map((l) => ({ kind: l.kind, line: l.line })),
        vehicle: plan.mode,
        districts: crossed(plan.line, (x, y) => model.districtAt(ctx, x, y, 0)?.id),
        points: new Map(met.map((m) => [exact[m.i]!.id, m.at])),
      },
    };
  }, [plan, key, engine, lit]);
}

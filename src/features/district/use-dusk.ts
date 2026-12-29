// The opening of a district: its photo by day, then evening, then its lights, type by type.
import { useEffect, useMemo, useState } from 'react';
import type { AtlasDistrict } from '../../api/index.ts';
import { calm } from '../../ui/motion-gate.ts';

/** Districts already opened in this visit: the evening falls once, not every time. */
const seen = new Set<string>();
/** Long enough for the camera to arrive, so that the photo is seen by day first. */
const DAY = 1300;
const EACH = 260;

export interface Dusk {
  /** Evening has begun. */
  dusk: boolean;
  /** Types whose lights are on; undefined once all are. */
  on: ReadonlySet<string> | undefined;
  /** Straight to the end. */
  skip: () => void;
}

export function useDusk(d: AtlasDistrict, ready: boolean): Dusk {
  // Biggest type first: most of the district lights up at once, the rest twinkles in.
  const types = useMemo(() => Object.entries(d.points_by_type).sort((a, b) => b[1] - a[1]), [d]);
  const [step, setStep] = useState(() => (seen.has(d.id) || calm() ? Infinity : -1));
  useEffect(() => {
    if (!ready || step > types.length) return;
    const wait = step < 0 ? DAY : step === 0 ? 420 : EACH;
    const timer = window.setTimeout(() => {
      seen.add(d.id);
      setStep(step + 1);
    }, wait);
    return () => window.clearTimeout(timer);
  }, [ready, step, types.length, d.id]);
  return useMemo(() => {
    const done = step >= types.length;
    return {
      dusk: step >= 0,
      on: done ? undefined : new Set(types.slice(0, Math.max(0, step)).map(([t]) => t)),
      skip: () => setStep(Infinity),
    };
  }, [step, types]);
}

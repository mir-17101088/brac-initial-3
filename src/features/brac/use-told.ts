// The map while BRAC's story is told: dark, except for what the sentence is about. A district it
// names is amber, a kind of centre glows where it stands today.
import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useAtlasIndex } from '../../api/index.ts';
import { districtsWith } from '../../lib/brac-facts.ts';
import { bn } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { useStage } from '../../ui/atlas/AtlasProvider.tsx';
import type { Scene } from '../../ui/atlas/types.ts';
import { ALL, type Shown } from './chapters.ts';

export interface Told {
  id: string;
  /** "আড়ং: ১৯ জেলায় ৩৩টি।" */
  line: string;
}

/** Returns the kind of centre that glows, once the counts are there. */
export function useTold({ place, kind }: Shown): Told | undefined {
  const all = useAtlasIndex();
  const navigate = useNavigate();
  const district = all?.bySlug.get(place ?? '')?.id;
  const scene = useMemo<Scene>(
    () => ({
      base: 0.3,
      ...(kind === ALL ? { glow: 1 } : { points: (p) => p.type === kind, dim: 0 }),
      ...(district ? { labels: 'named', named: [district], warm: [district] } : { labels: 'none' }),
    }),
    [kind, district],
  );
  useStage({
    size: 'page',
    scene,
    // Close to the place, unless centres all over the country are lit as well.
    fit: district && !kind ? [district] : 'country',
    maxScale: 0.8,
    ms: 900,
    mode: kind ? 'tap' : 'none',
    on: kind ? { tap: () => void navigate(href.map(kind === ALL ? undefined : kind)) } : {},
  });
  const t = all?.atlas.point_types.find((x) => x.id === kind);
  return (
    all &&
    t && {
      id: t.id,
      line: `${t.name}: ${bn(districtsWith(t.id, all.atlas.districts))} জেলায় ${bn(t.count)}টি।`,
    }
  );
}

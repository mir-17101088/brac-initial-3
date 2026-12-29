import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAtlasIndex, useMyDistrict } from '../../api/index.ts';
import { districtsWith } from '../../lib/brac-facts.ts';
import { bn } from '../../lib/format/index.ts';
import { HOME_PHOTO } from '../../lib/home-photo.ts';
import { href } from '../../lib/paths/index.ts';
import { useLayers, useStage, WIDE } from '../../ui/atlas/AtlasProvider.tsx';
import type { Scene } from '../../ui/atlas/types.ts';
import { cx } from '../../ui/cx.ts';
import { Icon } from '../../ui/kit/Icon.tsx';
import large from '../../ui/kit/Large.module.css';
import { Title } from '../../ui/kit/Title.tsx';
import { calm } from '../../ui/motion-gate.ts';
import { Brac } from './Brac.tsx';
import { Browse } from './Browse.tsx';
import { Kinds } from './Kinds.tsx';
import { MyDistrict } from './MyDistrict.tsx';
import { Shuffle } from './Shuffle.tsx';
import { Today } from './Today.tsx';
import styles from './Home.module.css';

/** Someone who has read on chooses a kind: back up to the country, unless most of it is in view. */
function showCountry(): void {
  const stage = parseFloat(document.documentElement.style.getPropertyValue('--stage'));
  if (window.innerWidth < WIDE && window.scrollY > stage * 0.4)
    window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
}

export function HomePage() {
  const all = useAtlasIndex();
  const mine = useMyDistrict();
  const navigate = useNavigate();
  const [kind, setKind] = useState<string>();
  const scene = useMemo<Scene>(
    () => ({
      labels: 'none',
      base: 0.3,
      warm: mine ? [mine.id] : [],
      warmPoints: mine ? [mine.id] : [],
      // A chosen kind: its centres alone, and without `glow` a few dozen are drawn larger.
      ...(kind ? { points: (p) => p.type === kind, dim: 0 } : { glow: 1 }),
    }),
    [mine, kind],
  );
  // index.html has drawn the words already when the app starts here. Later they wait until the map
  // has moved out of their way.
  const [later] = useState(() => !document.documentElement.hasAttribute('data-home'));
  useEffect(() => () => document.documentElement.removeAttribute('data-home'), []);
  useLayers();
  useStage({
    size: 'home',
    ms: 700,
    scene,
    mode: 'tap',
    wave: true,
    photo: HOME_PHOTO,
    // From edge to edge. The words have its two empty corners: the number the north-east, the
    // question the Bay.
    pad: (_w, _h, wide) => (wide ? {} : { t: 4, b: 4 }),
    on: {
      tap: ({ district }) => {
        const d = district && all?.byId.get(district);
        if (d) void navigate(href.map('d', d.slug));
      },
    },
  });
  const total = all?.atlas.service_point_total;
  const chosen = all?.atlas.point_types.find((t) => t.id === kind);

  return (
    <div className={cx(large.large, styles.home, 'stack')}>
      {all && total ? (
        <p key={kind ?? 'all'} className={cx(styles.total, later && styles.later)}>
          <b className="num">{bn(chosen?.count ?? total)}</b>
          {chosen
            ? `কেন্দ্র, ${bn(districtsWith(chosen.id, all.atlas.districts))} জেলায়`
            : `ব্র্যাক কেন্দ্র, ${bn(all.atlas.districts.length)} জেলায়`}
        </p>
      ) : null}
      <div className={cx(styles.hero, later && styles.later)}>
        <Title>আজ কোথায় যাবেন?</Title>
      </div>
      <Link to={href.find()} state={{ focus: true }} className={cx(styles.search, 'card')}>
        জেলা, কেন্দ্র বা কোড
        <i>
          <Icon name="search" />
        </i>
      </Link>
      <Kinds
        kind={kind}
        onChange={(next) => {
          setKind(next);
          showCountry();
        }}
      />
      <Brac />
      <Today />
      <div className={cx(styles.pair, 'stack')}>
        <MyDistrict />
        <Shuffle />
      </div>
      <Browse />
    </div>
  );
}

// "Let's go somewhere": deals a district I haven't been to, with one true reason to go.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAtlasIndex, useVisits, type AtlasDistrict } from '../../api/index.ts';
import { bn } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { DistrictPicture } from '../../ui/atlas/DistrictPicture.tsx';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { calm } from '../../ui/motion-gate.ts';
import { pickNext, reasonFor } from './reason.ts';
import styles from './Home.module.css';

/** Eight outlines flick past, slowing down; the last one stays. */
const NONE: ReadonlySet<string> = new Set();
const FLICKS = [90, 90, 105, 120, 145, 175, 205, 240];

export function Shuffle() {
  const all = useAtlasIndex();
  const visits = useVisits();
  // Without a line nobody knows where I have been: then any district will do.
  const seen = visits.seen ?? (visits.lost ? NONE : undefined);
  const [shown, setShown] = useState<AtlasDistrict>();
  const [settled, setSettled] = useState(false);
  const recent = useRef<string[]>([]);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const unseen = useMemo(
    () => (all && seen ? all.atlas.districts.filter((d) => !seen.has(d.id)) : []),
    [all, seen],
  );
  if (!all || !seen) return <section className={cx(styles.shuffle, 'card')} />;
  if (!unseen.length)
    return (
      <section className={cx(styles.shuffle, 'card')}>
        <h2>সব জেলায় যাওয়া শেষ!</h2>
        <Button to={href.me()}>আমার দেখা</Button>
      </section>
    );

  const deal = () => {
    window.clearTimeout(timer.current);
    const land = () => {
      const d = pickNext(unseen, recent.current);
      if (!d) return;
      recent.current = [d.id, ...recent.current].slice(0, 12);
      setShown(d);
      setSettled(true);
    };
    if (calm()) return land();
    setSettled(false);
    const flick = (i: number) => {
      if (i === FLICKS.length) return land();
      setShown(unseen[Math.floor(Math.random() * unseen.length)]);
      timer.current = window.setTimeout(() => flick(i + 1), FLICKS[i]);
    };
    flick(0);
  };
  // Before the first deal: the nearest unseen neighbour of somewhere I have been.
  const waiting = shown ?? unseen.find((d) => d.neighbours.some((n) => seen.has(n))) ?? unseen[0]!;
  const open = settled && shown;

  return (
    <section className={cx(styles.shuffle, 'card')} aria-labelledby="shuffle">
      <div className={styles.shuffleText} aria-live="polite">
        <h2 id="shuffle" className={open ? styles.open : undefined}>
          {open ? shown.name : `${bn(unseen.length)}টি জেলায় এখনো যাওয়া হয়নি`}
        </h2>
        {open ? <p>{reasonFor(shown, all.atlas, seen)}</p> : null}
      </div>
      <div className={styles.shuffleActs}>
        {open ? (
          <>
            <Button to={href.district(shown.slug)}>ঘুরে দেখুন</Button>
            <Button kind="text" onClick={deal}>
              আরেকটা
            </Button>
          </>
        ) : (
          <Button icon="shuffle" onClick={deal}>
            চলুন কোথাও যাই
          </Button>
        )}
      </div>
      <div className={open ? styles.dealt : styles.dealing}>
        <DistrictPicture
          key={open ? shown.id : 'slot'}
          id={waiting.id}
          photo={open ? waiting.picture?.src : undefined}
          width={132}
          height={132}
          plain={!open}
        />
      </div>
    </section>
  );
}

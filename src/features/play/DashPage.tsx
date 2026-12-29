// How many districts can you find in 60 seconds? A near tap counts; a miss stops the clock while
// the map shows the right place. No points, no stamps, only a personal best on this phone.
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { useAtlasIndex } from '../../api/index.ts';
import { bn, count } from '../../lib/format/index.ts';
import { keepBest, readBest } from '../../lib/game/best.ts';
import { href } from '../../lib/paths/index.ts';
import { usePageChrome } from '../../lib/shell/index.ts';
import { KM_PER_UNIT } from '../../lib/travel/index.ts';
import { useAtlas, useStage } from '../../ui/atlas/AtlasProvider.tsx';
import { Shape } from '../../ui/atlas/Shape.tsx';
import type { Scene } from '../../ui/atlas/types.ts';
import { usePeek } from '../../ui/atlas/usePeek.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Icon } from '../../ui/kit/Icon.tsx';
import { drawDistrict, SECONDS } from './dash.ts';
import styles from './Short.module.css';

/** A finger on a 24 px district needs some grace, in CSS pixels. */
const GRACE = 22;
const SHOW_MISS = 1300;
interface Miss {
  x: number;
  y: number;
  km: number;
}

export function DashPage() {
  const all = useAtlasIndex();
  const { engine } = useAtlas();
  const [panel, peek] = usePeek();
  const [phase, setPhase] = useState<'idle' | 'playing' | 'over'>('idle');
  const [order, setOrder] = useState<string[]>([]);
  const [at, setAt] = useState(0);
  const [found, setFound] = useState<string[]>([]);
  const [missed, setMissed] = useState<string[]>([]);
  const [miss, setMiss] = useState<Miss | null>(null);
  const [left, setLeft] = useState(SECONDS);
  const [record, setRecord] = useState(false);
  /** Nothing to compare with yet. */
  const [first, setFirst] = useState(false);
  const best = readBest().dash;
  const asked = phase === 'playing' ? all?.byId.get(order[at] ?? '') : undefined;
  usePageChrome({ bar: phase !== 'playing' });

  const draw = (asked: readonly string[]): string[] => {
    const sized = (all?.atlas.districts ?? []).map(({ id }) => {
      const b = engine!.model.district(id)!.box;
      return { id, size: Math.min(b[2] - b[0], b[3] - b[1]) };
    });
    const id = drawDistrict(sized, asked);
    return id === undefined ? [...asked] : [...asked, id];
  };
  const start = () => {
    if (!all || !engine) return;
    setOrder(draw([]));
    setAt(0);
    setFound([]);
    setMissed([]);
    setMiss(null);
    setLeft(SECONDS);
    setPhase('playing');
  };

  const score = found.length;
  const finish = (n: number) => {
    setMiss(null);
    setFirst(n > 0 && readBest().dash === undefined);
    setRecord(n > 0 && keepBest('dash', n));
    setPhase('over');
  };
  const advance = (n: number) => {
    setMiss(null);
    const more = draw(order);
    if (more.length === order.length) finish(n);
    else {
      setOrder(more);
      setAt(at + 1);
    }
  };
  const tick = useEffectEvent((seconds: number) => {
    if (left <= seconds) finish(score);
    else setLeft(left - seconds);
  });
  // The clock stands still while a miss is shown.
  const running = phase === 'playing' && !miss;
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      tick((now - last) / 1000);
      last = now;
    }, 100);
    return () => window.clearInterval(timer);
  }, [running]);

  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const scene = useMemo<Scene>(() => {
    if (phase === 'idle') return { labels: 'none', soft: 0.6 };
    if (phase === 'over')
      return {
        labels: 'none',
        warm: found,
        soft: 0.25,
        haze: 0,
        // The last miss is outlined and named: amber is for what was found.
        ...(missed.length
          ? { focus: missed[missed.length - 1]!, lead: missed[missed.length - 1]! }
          : {}),
      };
    const place = asked && engine?.model.district(asked.id);
    return {
      warm: found,
      soft: 0.2,
      haze: 0,
      borders: true,
      water: 1,
      labels: 'named',
      quietUnder: true,
      ...(miss && asked && place
        ? {
            right: [asked.id],
            named: [asked.id],
            pins: [{ x: miss.x, y: miss.y, kind: 'guess' }],
            link: [miss.x, miss.y, place.label[0], place.label[1]],
          }
        : {}),
    };
  }, [phase, found, missed, miss, asked, engine]);

  useStage({
    size: 'full',
    peek: phase === 'playing' ? 64 : peek,
    scene,
    // Whichever district is asked for, it is in view.
    mode: phase === 'playing' ? 'still' : 'none',
    pad: () => (phase === 'playing' ? { t: 34 } : {}),
    on: {
      tap: ({ x, y }) => {
        if (!asked || miss || !engine) return;
        const gap = engine.model.gapTo(asked.id, x, y);
        if (gap * engine.scale <= GRACE) {
          setFound((f) => [...f, asked.id]);
          engine.burst(asked.label[0]!, asked.label[1]!);
          advance(score + 1);
          return;
        }
        setMissed((m) => [...m, asked.id]);
        setMiss({ x, y, km: gap * KM_PER_UNIT });
        timer.current = window.setTimeout(() => advance(score), SHOW_MISS);
      },
    },
  });

  if (phase === 'playing')
    return createPortal(
      <>
        <div className={styles.question} role="status">
          <p key={asked?.id} className={styles.asked}>
            {asked?.name}
            {miss ? '' : ' কোথায়?'}
          </p>
          {miss ? (
            <span className={styles.off}>~{bn(Math.max(1, miss.km))} কিমি দূরে</span>
          ) : (
            <span>{count(score)} হলো</span>
          )}
        </div>
        <div className={styles.clock} data-bar>
          <i style={{ transform: `scaleX(${left / SECONDS})` }} />
          <p>
            <Icon name="clock" size={24} />
            <b className="num">{bn(Math.ceil(left))}</b>
          </p>
          <button type="button" onClick={() => setPhase('idle')}>
            খেলা থামান
          </button>
        </div>
      </>,
      document.body,
    );

  return (
    <div ref={panel} className={styles.panel}>
      {phase === 'idle' ? (
        <>
          <h1>৬০ সেকেন্ডে কয়টা?</h1>
          <p>জেলার নাম দেখে মানচিত্রে তার জায়গায় চাপ দিন। কাছাকাছি চাপ দিলেও চলবে।</p>
          {best !== undefined ? <p className="small">আপনার সেরা {count(best)}</p> : null}
          <Button kind="main" wide onClick={start} disabled={!all || !engine}>
            শুরু করুন
          </Button>
        </>
      ) : (
        <>
          <h1>
            <b className="num">{bn(score)}</b> জেলা ঠিক জায়গায়
          </h1>
          <p>
            {first
              ? 'পরের বার এটি ছাড়িয়ে যান।'
              : record
                ? 'আপনার নতুন সেরা!'
                : best !== undefined
                  ? `আপনার সেরা ${count(best)}`
                  : 'আরেকবার চেষ্টা করুন, হয়ে যাবে।'}
          </p>
          <div className={styles.acts}>
            <Button kind="main" onClick={start}>
              আবার খেলুন
            </Button>
            <Button to={href.play()}>খেলায় ফিরুন</Button>
          </div>
          {missed.length ? (
            <>
              <h3>এগুলো মেলেনি, দেখে নিন</h3>
              <ul className={styles.missed}>
                {missed.slice(0, 9).map((id) => {
                  const d = all?.byId.get(id);
                  return d ? (
                    <li key={id}>
                      <Link to={href.district(d.slug)}>
                        <Shape mark={d.mark} size={32} />
                        {d.name}
                      </Link>
                    </li>
                  ) : null;
                })}
              </ul>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}

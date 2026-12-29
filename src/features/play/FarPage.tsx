// How far is it by road? Slide, and a ring grows on the map from the first town: the straight
// distance. Then the road draws itself, and shows why it is always longer.
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { atlasQueries, useAtlasIndex } from '../../api/index.ts';
import { bn } from '../../lib/format/index.ts';
import { keepBest, readBest } from '../../lib/game/best.ts';
import { href } from '../../lib/paths/index.ts';
import { KM_PER_UNIT, type Network } from '../../lib/travel/index.ts';
import { useAtlas, useLayers, useStage } from '../../ui/atlas/AtlasProvider.tsx';
import type { Scene } from '../../ui/atlas/types.ts';
import { usePeek } from '../../ui/atlas/usePeek.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Icon } from '../../ui/kit/Icon.tsx';
import { average, pickPair, ROUNDS, STEP, verdict, type Pair } from './far.ts';
import styles from './Short.module.css';
import today from './Today.module.css';

const MAX = 500;
/** Not answered yet: no number and no ring, because either would suggest an answer. */
const NONE = 0;
interface Round {
  /** "রাজবাড়ী থেকে ঢাকা" */
  way: string;
  km: number;
  guess: number;
}
const off = (rounds: readonly Round[]) => average(rounds.map((r) => Math.abs(r.guess - r.km)));

export function FarPage() {
  const network = useQuery(atlasQueries.network());
  const [panel, peek] = usePeek();
  useLayers('base', 'travel');
  if (network.data) return <Game net={network.data} />;
  return (
    <Waiting
      panel={panel}
      peek={peek}
      failed={network.isError}
      retry={() => void network.refetch()}
    />
  );
}

const still: Scene = { labels: 'none', soft: 0.4 };
function Waiting({
  panel,
  peek,
  failed,
  retry,
}: {
  panel: (el: HTMLElement | null) => void;
  peek: number;
  failed: boolean;
  retry: () => void;
}) {
  useStage({ size: 'full', peek, scene: still });
  return (
    <div ref={panel} className={styles.panel}>
      <h1>কত দূর?</h1>
      <p>{failed ? 'পথের তথ্য আসেনি।' : 'পথের তথ্য আসছে'}</p>
      {failed ? (
        <Button kind="text" onClick={retry}>
          আবার চেষ্টা করুন
        </Button>
      ) : null}
    </div>
  );
}

function Game({ net }: { net: Network }) {
  const all = useAtlasIndex();
  const { engine } = useAtlas();
  const [panel, peek] = usePeek();
  const [pair, setPair] = useState<Pair | null>(() => pickPair(net, []));
  const [used, setUsed] = useState<string[]>([]);
  const [guess, setGuess] = useState(NONE);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [phase, setPhase] = useState<'guess' | 'answer' | 'over'>('guess');
  const [shown, setShown] = useState(1);
  const [record, setRecord] = useState(false);
  /** Nothing to compare with yet. */
  const [first, setFirst] = useState(false);

  const next = (before: readonly string[]) => {
    const p = pickPair(net, before);
    if (!p) return;
    setPair(p);
    setUsed([...before]);
    setGuess(NONE);
    setPhase('guess');
  };

  const from = pair && all?.byId.get(pair.from);
  const to = pair && all?.byId.get(pair.to);
  const ends = useMemo(() => {
    const at = (id: string) => net.towns[id];
    const [a, b] = [pair && at(pair.from), pair && at(pair.to)];
    return a && b ? { a, b } : null;
  }, [net, pair]);
  const scene = useMemo<Scene>(() => {
    if (!ends || !pair || !from || !to) return { labels: 'none', soft: 0.4 };
    const answered = phase !== 'guess';
    return {
      soft: 0.1,
      haze: 0,
      base: answered ? 0.9 : 0.3,
      net: 'road',
      labels: 'none',
      pins: [
        { x: ends.a[0], y: ends.a[1], kind: 'from', label: from.name },
        { x: ends.b[0], y: ends.b[1], kind: 'to', label: to.name },
      ],
      ...(guess ? { ring: { x: ends.a[0], y: ends.a[1], r: guess / KM_PER_UNIT } } : {}),
      ...(answered
        ? {
            route: {
              key: `${pair.from} ${pair.to}`,
              line: pair.plan.line,
              parts: pair.plan.legs.map((l) => ({ kind: l.kind, line: l.line })),
              vehicle: 'road',
            },
          }
        : {}),
    };
  }, [ends, pair, from, to, phase, guess]);
  useStage({
    size: 'full',
    peek,
    scene,
    fit: ends
      ? {
          box: [
            Math.min(ends.a[0], ends.b[0]) - 40,
            Math.min(ends.a[1], ends.b[1]) - 40,
            Math.max(ends.a[0], ends.b[0]) + 40,
            Math.max(ends.a[1], ends.b[1]) + 40,
          ],
        }
      : 'country',
    pad: () => ({ t: 30, b: 10, l: 24, r: 24 }),
    maxScale: 3,
    mode: 'full',
  });

  const answer = () => {
    if (!pair || !from || !to) return;
    setRounds((r) => [...r, { way: `${from.name} থেকে ${to.name}`, km: pair.plan.km, guess }]);
    setPhase('answer');
    setShown(0);
  };
  const km = pair?.plan.km ?? 0;
  useEffect(() => {
    if (phase === 'answer') engine?.play(Math.min(3400, 1500 + km * 6), setShown, 350);
  }, [phase, engine, km]);
  const finish = () => {
    setFirst(readBest().far === undefined);
    setRecord(keepBest('far', off(rounds)));
    setPhase('over');
  };

  if (!pair || !from || !to) return <div ref={panel} />;

  if (phase === 'over')
    return (
      <div ref={panel} className={styles.panel}>
        <h1>
          <b className="num">{bn(off(rounds))}</b> কিমি গড়ে এদিক-ওদিক
        </h1>
        <p>
          {first
            ? 'পরের বার আরও কাছাকাছি হোক।'
            : record
              ? 'এটাই আপনার নতুন সেরা!'
              : `আপনার সেরা গড়ে ${bn(readBest().far ?? 0)} কিমি।`}
        </p>
        <ul className={styles.five}>
          {rounds.map((r) => (
            <li key={r.way}>
              <span>{r.way}</span>
              <i>
                ~{bn(r.km)} কিমি, বলেছেন {bn(r.guess)}
              </i>
            </li>
          ))}
        </ul>
        <div className={styles.acts}>
          <Button
            kind="main"
            onClick={() => {
              setRounds([]);
              next([]);
            }}
          >
            আবার খেলুন
          </Button>
          <Button to={href.play()}>খেলায় ফিরুন</Button>
        </div>
      </div>
    );

  const round = phase === 'answer' ? rounds.length : rounds.length + 1;
  const step = (by: number) => setGuess((g) => Math.min(MAX, Math.max(0, g + by)));
  return (
    <div ref={panel} className={styles.panel}>
      <h1 className={styles.ask}>
        {from.name} থেকে {to.name}, রাস্তায় কত কিমি?
      </h1>
      {phase === 'guess' ? (
        <>
          <div className={styles.slide}>
            <button type="button" aria-label={`${bn(STEP)} কিমি কমান`} onClick={() => step(-STEP)}>
              <Icon name="minus" />
            </button>
            <output className={styles.km} htmlFor="guess">
              <b className="num">{guess ? bn(guess) : '?'}</b> কিমি
            </output>
            <button type="button" aria-label={`${bn(STEP)} কিমি বাড়ান`} onClick={() => step(STEP)}>
              <Icon name="plus" />
            </button>
          </div>
          <div className={styles.range}>
            <i aria-hidden="true">
              <i style={{ width: `${(guess / MAX) * 100}%` }} />
            </i>
            <input
              id="guess"
              type="range"
              min={0}
              max={MAX}
              step={STEP}
              value={guess}
              aria-label="আপনার আন্দাজ, কিলোমিটারে"
              aria-valuetext={guess ? `${bn(guess)} কিলোমিটার` : 'এখনো ঠিক করা হয়নি'}
              onChange={(e) => setGuess(Number(e.target.value))}
            />
          </div>
          {round === 1 ? (
            <p className="small">গোল দাগ সোজা দূরত্ব দেখায়। রাস্তা ঘুরে যায়, তাই বেশি হয়।</p>
          ) : null}
          <div className={today.slot} aria-live="polite">
            {guess ? (
              <Button kind="main" wide onClick={answer}>
                এটাই আমার উত্তর
              </Button>
            ) : (
              <p>দাগ টেনে দূরত্ব ঠিক করুন</p>
            )}
          </div>
        </>
      ) : (
        <>
          <p className="count" aria-live="polite">
            <b className="num">~{bn(km * shown)}</b>
            <span>
              কিমি রাস্তায় <br />
              <strong>{shown < 1 ? '\u00a0' : verdict(km, guess)}</strong>
            </span>
          </p>
          <div className={styles.acts}>
            {round < ROUNDS ? (
              <Button kind="main" onClick={() => next([...used, pair.from, pair.to])}>
                পরের পথ
              </Button>
            ) : (
              <Button kind="main" onClick={finish}>
                ফলাফল দেখুন
              </Button>
            )}
            <Button to={href.route(from.slug, to.slug)}>পুরো পথ দেখুন</Button>
          </div>
        </>
      )}
      <p className={styles.rounds}>
        {bn(round)}/{bn(ROUNDS)}
      </p>
    </div>
  );
}

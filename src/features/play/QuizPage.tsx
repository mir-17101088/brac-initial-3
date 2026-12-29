// The quiz: ten questions about the districts. The map stays quiet while a question is open and shows
// the district after the answer.
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { adminAreasQuery, useApiClient, useAtlasIndex } from '../../api/index.ts';
import { bn } from '../../lib/format/index.ts';
import { keepBest, readBest } from '../../lib/game/best.ts';
import { playableUpazilas } from '../../lib/game/upazilas.ts';
import { href } from '../../lib/paths/index.ts';
import { useStage } from '../../ui/atlas/AtlasProvider.tsx';
import { Shape } from '../../ui/atlas/Shape.tsx';
import type { Scene } from '../../ui/atlas/types.ts';
import { usePeek } from '../../ui/atlas/usePeek.ts';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Icon } from '../../ui/kit/Icon.tsx';
import { SourceLink } from '../../ui/kit/Source.tsx';
import facts from './facts.json';
import styles from './Quiz.module.css';
import {
  LENGTH,
  nextLevel,
  nextQuestion,
  type Level,
  type Question,
  type QuizData,
} from './quiz.ts';

export function QuizPage() {
  const all = useAtlasIndex();
  const areas = useQuery(adminAreasQuery(useApiClient())).data;
  const data = useMemo<QuizData | null>(
    () =>
      all && areas
        ? {
            atlas: all.atlas,
            upazilas: playableUpazilas(areas.upazilas, all.atlas.districts),
            facts,
          }
        : null,
    [all, areas],
  );
  return data ? <Game data={data} /> : null;
}

function Game({ data }: { data: QuizData }) {
  const all = useAtlasIndex();
  const [panel, peek] = usePeek();
  const [asked, setAsked] = useState<Question[]>(() => [nextQuestion(data, [], 1)]);
  const [picked, setPicked] = useState<number[]>([]);
  const [level, setLevel] = useState<Level>(1);
  const [over, setOver] = useState(false);
  const [record, setRecord] = useState(false);
  /** Nothing to compare with yet. */
  const [first, setFirst] = useState(false);

  const q = asked[asked.length - 1]!;
  const answered = picked.length === asked.length;
  const mine = answered ? picked[picked.length - 1]! : null;
  const place = answered && !over ? q.district : null;
  const score = picked.filter((p, i) => p === asked[i]!.right).length;
  const scene = useMemo<Scene>(
    () =>
      place
        ? {
            only: [place],
            warm: [place],
            warmPoints: [place],
            dim: 0.3,
            labels: 'none',
            lead: place,
          }
        : { labels: 'none', dim: 0.5, soft: 0.4 },
    [place],
  );
  useStage({ size: 'full', peek, scene, fit: 'country', maxScale: 2, mode: 'still' });

  const pick = (i: number) => {
    const answers = [...picked, i].map((p, n) => p === asked[n]!.right);
    setPicked([...picked, i]);
    setLevel(nextLevel(level, answers));
  };
  const next = () => {
    if (asked.length < LENGTH) return setAsked([...asked, nextQuestion(data, asked, level)]);
    setFirst(readBest().quiz === undefined);
    setRecord(keepBest('quiz', score));
    setOver(true);
  };
  const again = () => {
    setAsked([nextQuestion(data, [], 1)]);
    setPicked([]);
    setLevel(1);
    setOver(false);
  };

  if (over) {
    // "Of the four ..." says nothing once the four are gone.
    const learned = [
      ...new Set(asked.filter((x, i) => picked[i] !== x.right).map((x) => x.teach)),
    ].filter((line) => !line.startsWith('চারটির মধ্যে'));
    return (
      <div ref={panel} className={styles.panel}>
        <h1>
          {bn(LENGTH)}টির মধ্যে {bn(score)}টি ঠিক
        </h1>
        <p>
          {first
            ? 'পরের বার আরও বেশি হোক।'
            : record
              ? 'এটাই আপনার নতুন সেরা!'
              : `আপনার সেরা ${bn(readBest().quiz ?? score)}টি।`}
        </p>
        <div className={styles.acts}>
          <Button kind="main" onClick={again}>
            আবার খেলুন
          </Button>
          <Button to={href.play()}>খেলায় ফিরুন</Button>
        </div>
        {learned.length ? (
          <>
            <h2>যা নতুন জানলেন</h2>
            <ul className={styles.learned}>
              {learned.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    );
  }

  const outline = q.show ? all?.byId.get(q.show)?.mark : undefined;
  const found = place ? all?.byId.get(place) : undefined;
  return (
    <div ref={panel} className={styles.panel}>
      <p className={styles.rounds}>
        {bn(asked.length)}/{bn(LENGTH)}
      </p>
      <h1 className={styles.ask}>{q.ask}</h1>
      {outline ? <Shape mark={outline} size={96} on className={styles.outline ?? ''} /> : null}
      <ul className={cx(styles.options, q.options[0]!.outline && styles.shapes)}>
        {q.options.map((o, i) => {
          const mark = o.outline ? all?.byId.get(o.outline)?.mark : undefined;
          if (answered && i !== q.right && i !== mine) return null;
          return (
            <li key={o.text}>
              <button
                type="button"
                disabled={answered}
                aria-label={mark && !answered ? `আকৃতি ${bn(i + 1)}` : undefined}
                className={cx(answered && (i === q.right ? styles.good : styles.bad))}
                onClick={() => pick(i)}
              >
                {mark ? <Shape mark={mark} size={64} on={answered && i === q.right} /> : null}
                {mark && !answered ? null : <span>{o.text}</span>}
                {answered ? <Icon name={i === q.right ? 'check' : 'close'} size={20} /> : null}
              </button>
            </li>
          );
        })}
      </ul>
      <div aria-live="polite">
        {answered ? (
          <p className={styles.teach}>
            {mine === q.right ? 'ঠিক! ' : ''}
            {q.teach}
          </p>
        ) : null}
      </div>
      {answered && q.source ? (
        <p className={cx('small', styles.source)}>
          সূত্র: <SourceLink source={q.source.title} url={q.source.url} />
        </p>
      ) : null}
      {answered ? (
        <div className={styles.acts}>
          <Button kind="main" onClick={next}>
            {asked.length < LENGTH ? 'পরের প্রশ্ন' : 'ফলাফল দেখুন'}
          </Button>
          {found ? <Button to={href.district(found.slug)}>{found.name}</Button> : null}
        </div>
      ) : null}
    </div>
  );
}

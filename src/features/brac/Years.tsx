// The story year by year: arrows, a slider or a flick go through it, and the map above shows what
// each year is about. The control stands over the text, so it stays put however long the text is.
import { useRef } from 'react';
import { useAtlasIndex } from '../../api/index.ts';
import { bn, formatDate } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { useSwipe } from '../../lib/use-swipe.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Icon } from '../../ui/kit/Icon.tsx';
import { Source } from '../../ui/kit/Source.tsx';
import { YEARS } from './chapters.ts';
import { useTold } from './use-told.ts';
import styles from './Brac.module.css';

const LAST = YEARS.length - 1;

export function Years({ at, onStep }: { at: number; onStep: (at: number) => void }) {
  const all = useAtlasIndex();
  const text = useRef<HTMLDivElement>(null);
  const step = YEARS[at]!;
  const told = useTold(step);
  const go = (to: number) => onStep(Math.min(LAST, Math.max(0, to)));
  useSwipe(text, (dir) => go(at + dir));
  const year = step.year ?? 'আজ';

  return (
    <section aria-label="বছরে বছরে">
      <div className={styles.control}>
        <button
          type="button"
          className={styles.before}
          aria-label="আগের বছর"
          disabled={at === 0}
          onClick={() => go(at - 1)}
        >
          <Icon name="right" />
        </button>
        <input
          type="range"
          min={0}
          max={LAST}
          value={at}
          aria-label="বছর"
          aria-valuetext={year}
          style={{ '--at': `${(at / LAST) * 100}%` } as React.CSSProperties}
          onChange={(e) => go(Number(e.target.value))}
        />
        <button
          type="button"
          className={styles.after}
          aria-label="পরের বছর"
          disabled={at === LAST}
          onClick={() => go(at + 1)}
        >
          <Icon name="right" />
        </button>
      </div>
      <div ref={text} className={styles.told} aria-live="polite">
        <div key={at}>
          <p className="num">{year}</p>
          {step.facts.map((f) => (
            <p key={f.id}>{f.text}</p>
          ))}
          {step.year !== null ? (
            <Source of={step.facts} />
          ) : all ? (
            <>
              <p>
                {`${bn(all.atlas.districts.length)} জেলায় ব্র্যাকের ${bn(all.atlas.service_point_total)}টি কেন্দ্র।`}
              </p>
              <p className="small">
                সূত্র: ব্র্যাকের কেন্দ্রের তালিকা, হালনাগাদ {formatDate(all.atlas.updated_at, 'bn')}
              </p>
              <Button kind="main" wide to={href.map()}>
                মানচিত্রে দেখুন
              </Button>
            </>
          ) : null}
          {told ? <p className="small">মানচিত্রে আজকের কেন্দ্র। {told.line}</p> : null}
        </div>
      </div>
    </section>
  );
}

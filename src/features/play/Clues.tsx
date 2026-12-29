// The panel while a round is open: which clue, how much it is worth, and one place to answer.
import { useState } from 'react';
import { matchDistricts, type AtlasDistrict } from '../../api/index.ts';
import { bn, count } from '../../lib/format/index.ts';
import { clueNumber } from '../../lib/game/ring.ts';
import { Shape } from '../../ui/atlas/Shape.tsx';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Icon } from '../../ui/kit/Icon.tsx';
import { PlaceSearch } from '../../ui/kit/PlaceSearch.tsx';
import type { Round } from './use-round.ts';
import styles from './Today.module.css';

/** Said in the answer slot: a tap outside the lit area, a wrong answer, or no connection. */
export type Note = 'dark' | 'lost' | { wrong: string } | null;

interface CluesProps {
  round: Round;
  /** Districts that can still be the answer. */
  lit: readonly AtlasDistrict[];
  picked: AtlasDistrict | null;
  note: Note;
  busy: boolean;
  onPick: (d: AtlasDistrict) => void;
  onAnswer: () => void;
  onNext: () => void;
}

export function Clues({ round, lit, picked, note, busy, onPick, onAnswer, onNext }: CluesProps) {
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const [showAll, setShowAll] = useState(false);
  const n = clueNumber(round);
  const clue = round.clues[n - 1];
  const earlier = round.clues.slice(0, Math.min(n - 1, 4));
  const wrong = note !== null && typeof note === 'object' ? note.wrong : undefined;
  const hint =
    note === 'lost'
      ? 'উত্তর পৌঁছায়নি। ইন্টারনেট দেখে আবার দিন।'
      : note === 'dark'
        ? 'ওই এলাকায় নয়। আলো জ্বলা জেলায় চাপ দিন।'
        : n === 1
          ? 'যে জেলা মনে হচ্ছে, মানচিত্রে সেখানে চাপ দিন।'
          : `আলো জ্বলা ${count(lit.length)} জেলার একটি।`;

  return (
    <>
      {/* The reply to an answer comes first, before the new clue it opened. */}
      <div aria-live="polite">
        {wrong ? (
          <p className={styles.reply}>
            <Icon name="close" size={20} />
            {`${wrong} নয়। ${bn(n)} নম্বর সূত্র খুলেছে, আবার চেষ্টা করুন।`}
          </p>
        ) : null}
      </div>
      <div className={cx('count', styles.lead)}>
        {round.kind === 'practice' ? null : <b className="num">{bn(round.points_now)}</b>}
        <div>
          {/* Points first: "৪ ২ নম্বর সূত্র" would read as clue 42. */}
          <p className="small">
            {round.kind === 'practice' ? 'অনুশীলন, পয়েন্ট যোগ হয় না' : 'পয়েন্ট পাবেন এখন পারলে'}
          </p>
          <h1 className={styles.number}>{bn(n)} নম্বর সূত্র</h1>
        </div>
      </div>
      <div className={styles.steps} aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={cx(i <= n && styles.open)} />
        ))}
      </div>

      {typing ? null : (
        <div key={n} className={styles.clue} aria-live="polite">
          {n === 5 && round.outline ? (
            <div className={styles.shape}>
              <Shape mark={round.outline} size={96} />
              <p className="clue">জেলাটির আকার এমন।</p>
            </div>
          ) : (
            <p className="clue">{clue}</p>
          )}
          {earlier.length ? (
            <button
              type="button"
              className={cx(styles.earlier, showAll && styles.unfolded)}
              aria-expanded={showAll}
              onClick={() => setShowAll(!showAll)}
            >
              {showAll
                ? earlier.map((c, i) => (
                    <span key={c}>
                      {bn(i + 1)}. {c}
                    </span>
                  ))
                : `আগের সূত্র: ${earlier[earlier.length - 1]}`}
            </button>
          ) : null}
        </div>
      )}

      {typing ? (
        <div className={styles.typing}>
          <PlaceSearch
            small
            focus
            label="জেলার নাম লিখুন"
            value={text}
            onChange={setText}
            groups={[
              {
                rows: matchDistricts(lit, text)
                  .slice(0, 5)
                  .map((d) => ({ key: d.id, name: d.name, mark: d.mark })),
              },
            ]}
            onPick={(row) => {
              const d = lit.find((x) => x.id === row.key);
              if (!d) return;
              onPick(d);
              setTyping(false);
              setText('');
            }}
            empty={
              text
                ? 'আলো জ্বলা এলাকায় এই নামে জেলা নেই।'
                : `আলো জ্বলা ${count(lit.length)} জেলার যেকোনো একটির নাম লিখুন।`
            }
          />
        </div>
      ) : (
        <div className={styles.slot} aria-live="polite">
          {picked ? (
            <Button kind="main" wide disabled={busy} onClick={onAnswer}>
              {picked.name}, এটাই উত্তর
            </Button>
          ) : (
            <p className={cx(note && !wrong && styles.said)}>{hint}</p>
          )}
        </div>
      )}
      <div className={styles.other}>
        <Button kind="text" disabled={busy} onClick={onNext}>
          {n === 5
            ? 'উত্তর দেখুন'
            : round.kind === 'daily'
              ? 'আরেকটি সূত্র, ১ পয়েন্ট কমবে'
              : 'আরেকটি সূত্র'}
        </Button>
        <Button kind="text" onClick={() => setTyping(!typing)}>
          {typing ? 'মানচিত্রে ফিরুন' : 'নাম লিখুন'}
        </Button>
      </div>
    </>
  );
}

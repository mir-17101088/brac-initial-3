// The end of a round: the answer, what it earned, one true fact, and where to go next.
import type { AtlasDistrict } from '../../api/index.ts';
import { bn, formatDate } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { copy } from '../../lib/copy.ts';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Credits } from '../../ui/kit/Credits.tsx';
import { Title } from '../../ui/kit/Title.tsx';
import { toast } from '../../ui/kit/Toast.tsx';
import type { Round } from './use-round.ts';
import styles from './Today.module.css';

/** The result without the answer, so that a colleague can still play. */
async function send(text: string): Promise<void> {
  if (navigator.share) {
    // Closing the share sheet rejects: nothing to say then.
    await navigator.share({ text }).catch(() => undefined);
    return;
  }
  toast((await copy(text)) ? 'লেখাটি কপি হয়েছে, এবার পাঠিয়ে দিন' : 'এই ফোনে কপি করা গেল না');
}

export function Result({
  round,
  district: d,
  fresh,
  photo,
  onPractice,
}: {
  round: Round;
  district: AtlasDistrict;
  fresh: boolean;
  /** Its photo is on the map, so its credit belongs here. */
  photo: boolean;
  onPractice: () => void;
}) {
  const points = round.answer?.points ?? 0;
  const clue = 6 - points;
  const daily = round.kind === 'daily';
  return (
    <div className={styles.result}>
      <Title>{points ? `ঠিক ধরেছেন, ${d.name}!` : `এবার হলো না। জেলাটি ছিল ${d.name}।`}</Title>
      {points && daily ? (
        <p className={cx('count', fresh && styles.won)}>
          <b className="num">{bn(points)}</b>{' '}
          <span>
            পয়েন্ট যোগ হলো <br />
            {bn(clue)} নম্বর সূত্রে
          </span>
        </p>
      ) : (
        <p className={styles.score}>
          {points
            ? `${bn(clue)} নম্বর সূত্রে। অনুশীলন, তাই পয়েন্ট যোগ হয় না।`
            : daily
              ? 'কাল নতুন জেলা আসবে।'
              : 'আরেকটা চেষ্টা করে দেখুন।'}
        </p>
      )}
      {round.answer ? <p>{round.answer.fact}</p> : null}
      <Button kind="main" wide to={href.district(d.slug)}>
        {d.name} ঘুরে দেখুন
      </Button>
      <div className={styles.other}>
        {daily ? (
          <Button kind="text" to={href.week()}>
            এই সপ্তাহের তালিকা
          </Button>
        ) : null}
        {daily && points ? (
          <Button
            kind="text"
            onClick={() =>
              void send(
                `আজকের জেলা, ${formatDate(round.date, 'bn')}: ${bn(clue)} নম্বর সূত্রে ধরেছি`,
              )
            }
          >
            সহকর্মীকে পাঠান
          </Button>
        ) : null}
        <Button kind="text" onClick={onPractice}>
          {daily ? 'অনুশীলন করুন' : 'আরেকটা অনুশীলন'}
        </Button>
      </div>
      {photo && d.picture ? (
        <Credits rows={[{ name: d.name, credit: d.picture.credit, sample: d.picture.sample }]} />
      ) : null}
    </div>
  );
}

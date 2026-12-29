// Today's game, readable without a tap: the first clue is on the home page itself.
import { useQuery } from '@tanstack/react-query';
import { atlasQueries, useApiClient, useAtlasIndex } from '../../api/index.ts';
import { bn } from '../../lib/format/index.ts';
import { clueNumber } from '../../lib/game/ring.ts';
import { href } from '../../lib/paths/index.ts';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import styles from './Home.module.css';

export function Today() {
  const { data: round, isError } = useQuery(atlasQueries.today(useApiClient()));
  const all = useAtlasIndex();
  const answer = round?.answer;
  const name = answer && all?.byId.get(answer.district_id)?.name;
  const begun = !!round && round.points_now < 5;
  return (
    <section className={cx(styles.today, 'card')} aria-labelledby="today">
      <h2 id="today">{answer ? 'আজকের জেলা' : 'আজকের জেলা কোনটি?'}</h2>
      {answer && name ? (
        <>
          <p className="clue">
            {answer.points
              ? `আজকের জেলা ছিল ${name}। পেয়েছেন ${bn(answer.points)} পয়েন্ট।`
              : `আজকের জেলা ছিল ${name}। কাল নতুন জেলা আসবে।`}
          </p>
          <div className={styles.more}>
            <Button to={href.dash()} icon="clock">
              ৬০ সেকেন্ডে কয়টা?
            </Button>
            <Button to={href.far()} icon="route">
              কত দূর?
            </Button>
          </div>
          <Button kind="text" to={href.week()}>
            এই সপ্তাহের তালিকা
          </Button>
        </>
      ) : round ? (
        <>
          <p className="clue">{round.clues[round.clues.length - 1] ?? 'জেলাটির আকার দেখে বলুন।'}</p>
          <Button wide to={href.today()}>
            {begun ? 'খেলায় ফিরুন' : 'মানচিত্রে উত্তর দিন'}
          </Button>
          <p className="small">
            {begun
              ? `${bn(clueNumber(round))} নম্বর সূত্র চলছে, এখন পারলে ${bn(round.points_now)} পয়েন্ট`
              : 'এখন পারলে ৫ পয়েন্ট'}
          </p>
        </>
      ) : (
        <p className="small">
          {isError ? 'আজকের সূত্র আসেনি। একটু পরে আবার দেখুন।' : 'সূত্র আসছে'}
        </p>
      )}
    </section>
  );
}

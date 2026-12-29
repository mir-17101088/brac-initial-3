// This week's list: my row first, how far the next place is, then the top ten.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { atlasQueries, useApiClient, type Schema } from '../../api/index.ts';
import { bn, formatDate } from '../../lib/format/index.ts';
import { HOME_PHOTO } from '../../lib/home-photo.ts';
import { href } from '../../lib/paths/index.ts';
import { useOnline } from '../../lib/shell/index.ts';
import { useStage } from '../../ui/atlas/AtlasProvider.tsx';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Switch } from '../../ui/kit/Switch.tsx';
import { Title } from '../../ui/kit/Title.tsx';
import { gapLine } from './gap.ts';
import styles from './Week.module.css';

type Row = Schema<'BoardRow'>;

export function WeekPage() {
  const api = useApiClient();
  const client = useQueryClient();
  const online = useOnline();
  const query = atlasQueries.board(api);
  const { data: board, isError, refetch } = useQuery(query);
  const { data: round } = useQuery(atlasQueries.today(api));
  const hide = useMutation({
    mutationFn: (hidden: boolean) => api.put('/game/board', { body: { hidden } }),
    onSuccess: (b) => client.setQueryData(query.queryKey, b),
  });
  const answer = round?.answer?.district_id;
  const scene = useMemo(
    () =>
      answer
        ? { warm: [answer], warmPoints: [answer], labels: 'none' as const, lead: answer, soft: 0.6 }
        : { labels: 'none' as const, glow: 1 },
    [answer],
  );
  useStage({ size: 'band', photo: HOME_PHOTO, scene });

  return (
    <div className={cx(styles.week, 'cards')}>
      <section>
        <Title>এই সপ্তাহের তালিকা</Title>
        {board ? (
          <>
            <p className="small">
              {formatDate(board.week_start, 'bn')} থেকে। প্রতি রবিবার নতুন তালিকা শুরু হয়।
              {board.sample ? ' নামগুলো নমুনা।' : ''}
              {online ? '' : ' শেষ পাওয়া তালিকা দেখাচ্ছে।'}
            </p>
            {board.me ? (
              <p className={cx('count', styles.mine)}>
                <b className="num">{bn(board.me.rank)}</b>
                <span>
                  নম্বরে আপনি, {bn(board.me.points)} পয়েন্ট <br />
                  {gapLine(board.me, board.rows)}
                </span>
              </p>
            ) : (
              <div className={styles.join}>
                <p>
                  {board.rows.length
                    ? 'আজকের জেলা খেললে তালিকায় আপনার নাম আসবে।'
                    : 'এই সপ্তাহে এখনো কেউ খেলেননি। প্রথম হোন।'}
                </p>
                <Button kind="main" wide to={href.today()}>
                  আজকের জেলা খেলুন
                </Button>
              </div>
            )}
          </>
        ) : isError ? (
          <>
            <p>তালিকা আসেনি।</p>
            <Button kind="text" onClick={() => void refetch()}>
              আবার চেষ্টা করুন
            </Button>
          </>
        ) : (
          <p className="small">তালিকা আসছে</p>
        )}
      </section>
      {board ? (
        <>
          {board.rows.length ? (
            <section>
              <ol className={styles.rows}>
                {board.rows.map((r) => (
                  <li key={`${r.rank} ${r.name}`} className={cx(r.me && styles.me)}>
                    <BoardLine row={r} />
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
          <section>
            <Switch
              on={!board.hidden}
              disabled={hide.isPending}
              onChange={(on) => hide.mutate(!on)}
            >
              তালিকায় আমার নাম দেখান
            </Switch>
          </section>
        </>
      ) : null}
    </div>
  );
}

function BoardLine({ row }: { row: Row }) {
  return (
    <span className={styles.line}>
      <span className={styles.rank}>{bn(row.rank)}</span>
      <span className={styles.name}>{row.name}</span>
      <span>{bn(row.points)} পয়েন্ট</span>
    </span>
  );
}

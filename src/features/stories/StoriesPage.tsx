// Stories from colleagues, of one district or of all. None are published yet: an invitation, and what
// I have sent myself with its state.
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { atlasQueries, useApiClient, useAtlasIndex, type Schema } from '../../api/index.ts';
import { bn, formatRelativeDate } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { usePageChrome } from '../../lib/shell/index.ts';
import { useStage } from '../../ui/atlas/AtlasProvider.tsx';
import { Button } from '../../ui/kit/Button.tsx';
import { Title } from '../../ui/kit/Title.tsx';
import styles from './Stories.module.css';

const STATUS: Record<Schema<'SentStatus'>, string> = {
  waiting: 'যাচাইয়ের অপেক্ষায়',
  accepted: 'প্রকাশিত',
  declined: 'নেওয়া হয়নি',
};
const scene = { labels: 'none', glow: 1 } as const;

export function StoriesPage() {
  const { slug } = useParams();
  const all = useAtlasIndex();
  const d = slug ? all?.bySlug.get(slug) : undefined;
  const sent = useQuery(atlasQueries.myStories(useApiClient()));
  useStage({ size: 'off', scene });
  usePageChrome({ up: d ? href.district(d.slug) : href.me() });
  const mine = (sent.data?.items ?? []).filter((s) => !d || s.district_id === d.id);
  return (
    <div className="cards">
      <section>
        <Title>{d ? `${d.name} জেলার গল্প` : 'সহকর্মীদের গল্প'}</Title>
        <p className={styles.lead}>এখনো কোনো গল্প প্রকাশ হয়নি। প্রথমটি হতে পারে আপনার।</p>
        <Button kind="main" wide to={href.share(d?.slug)}>
          গল্প বা ছবি পাঠান
        </Button>
      </section>
      {mine.length ? (
        <section aria-labelledby="sent">
          <h2 id="sent">আমি যা পাঠিয়েছি</h2>
          <ul className={styles.sent}>
            {mine.map((s) => (
              <li key={s.id}>
                <p>{s.text}</p>
                <small>
                  {all?.byId.get(s.district_id)?.name}, {formatRelativeDate(s.sent_at, 'bn')}
                  {s.photo_count ? `, ${bn(s.photo_count)}টি ছবি` : ''}
                </small>
                <b>{STATUS[s.status]}</b>
                {s.note ? <p>{s.note}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : sent.isError ? (
        <Button kind="text" onClick={() => void sent.refetch()}>
          আপনার পাঠানো গল্প আসেনি, আবার চেষ্টা করুন
        </Button>
      ) : null}
    </div>
  );
}

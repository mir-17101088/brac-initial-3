// Sending a story: the text, photos and one tick. Text and photos are kept on this phone until they
// have gone, so signing in, a lost line or a closed app cost nothing.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  atlasQueries,
  isApiError,
  keyFor,
  sendOnce,
  useApiClient,
  useAtlasIndex,
  useAtlasLost,
  useMyDistrict,
  type Trace,
} from '../../api/index.ts';
import { useWithAccount } from '../../auth/index.ts';
import { bn } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { readMine, useMine, writeMine } from '../../lib/storage/mine.ts';
import { dropPhotos, photosOf } from '../../lib/storage/photos.ts';
import { usePhotos } from '../../lib/storage/use-photos.ts';
import { useStage } from '../../ui/atlas/AtlasProvider.tsx';
import { Coming } from '../../ui/kit/Coming.tsx';
import { DistrictField } from '../../ui/kit/DistrictField.tsx';
import { FileButton } from '../../ui/kit/FileButton.tsx';
import { AreaField } from '../../ui/kit/form.tsx';
import { Icon } from '../../ui/kit/Icon.tsx';
import { Title } from '../../ui/kit/Title.tsx';
import { toast } from '../../ui/kit/Toast.tsx';
import styles from './Stories.module.css';

const MOST = 5;
const KEY = 'bd.draft.story';
const DEMO = import.meta.env.VITE_AUTH_ADAPTER === 'mock';
const scene = { labels: 'none', glow: 1 } as const;
interface Draft extends Trace {
  text: string;
}
/** Unfinished stories by district; an older version kept the bare text. */
const drafts = (v: unknown) =>
  v && typeof v === 'object' ? (v as Record<string, Draft | string>) : {};
const draftOf = (v: unknown, id: string): Draft => {
  const d = drafts(v)[id] ?? '';
  return typeof d === 'string' ? { text: d } : d;
};

export function SharePage() {
  const { slug } = useParams();
  const all = useAtlasIndex();
  const lost = useAtlasLost();
  const mine = useMyDistrict();
  const kept = drafts(useMine(KEY));
  useStage({ size: 'off', scene });
  const id = (slug && all?.bySlug.get(slug)?.id) || Object.keys(kept)[0] || mine?.id || '26';
  if (!all) return <Coming what="পাতাটি" up={href.me()} {...lost} />;
  return <Share key={id} first={id} />;
}

function Share({ first }: { first: string }) {
  const all = useAtlasIndex()!;
  const api = useApiClient();
  const client = useQueryClient();
  const navigate = useNavigate();
  const withAccount = useWithAccount();
  const [id, setId] = useState(first);
  const { text } = draftOf(useMine(KEY), id);
  const { photos = [], busy, failed, add, remove } = usePhotos(`story-${id}`);
  const [agreed, setAgreed] = useState(false);
  const [wrong, setWrong] = useState<'text' | 'agreed'>();
  const now = () => draftOf(readMine(KEY), id);
  const write = (next: Draft | null) => {
    const rest = { ...drafts(readMine(KEY)) };
    if (next?.text) rest[id] = next;
    else delete rest[id];
    writeMine(KEY, rest);
  };
  const keep = (trace: Trace) => write({ text: now().text, ...trace });
  const story = (key: string, files: readonly string[] = []) => ({
    params: { header: { 'Idempotency-Key': key } },
    body: {
      district_id: id,
      text: text.trim(),
      ...(files.length ? { photos: [...files], photo_consent: true } : {}),
    },
  });
  const send = useMutation({
    mutationFn: async () =>
      sendOnce(api, await photosOf(`story-${id}`), 'story_photo', now(), keep, (key, files) =>
        api.post('/me/stories', story(key, files)),
      ),
    onSuccess: async () => {
      write(null);
      await dropPhotos(`story-${id}`);
      await client.invalidateQueries({ queryKey: atlasQueries.myStories(api).queryKey });
      toast(DEMO ? 'জমা হয়েছে। নমুনা সংস্করণে শুধু আপনি দেখছেন।' : 'জমা হয়েছে, ধন্যবাদ');
      void navigate(href.stories(all.byId.get(id)?.slug), { replace: true });
    },
  });
  return (
    <div className="cards">
      <section>
        <Title>গল্প বা ছবি পাঠান</Title>
        <form
          className={styles.form}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const bad =
              text.trim().length < 3 ? 'text' : photos.length && !agreed ? 'agreed' : null;
            setWrong(bad ?? undefined);
            if (bad) e.currentTarget.querySelector<HTMLElement>(`[name="${bad}"]`)?.focus();
            else if (!send.isPending)
              withAccount(
                'send',
                () => send.mutate(),
                () =>
                  photos.length
                    ? null
                    : { method: 'post', path: '/me/stories', init: story(keyFor(now(), keep)) },
              );
          }}
        >
          <DistrictField
            divisions={all.atlas.divisions}
            nameOf={(x) => all.byId.get(x)?.name}
            value={id}
            onChange={(x) => {
              setId(x);
              setAgreed(false);
            }}
          />
          <AreaField
            label="কী দেখলেন, কী ঘটল"
            name="text"
            rows={6}
            maxLength={4000}
            value={text}
            hint="যাচাইয়ের পর সহকর্মীরা আপনার নামসহ দেখবেন।"
            error={wrong === 'text' ? 'দু-এক লাইন লিখুন।' : undefined}
            onChange={(e) => write({ ...now(), text: e.target.value })}
          />
          {photos.length ? (
            <ul className={styles.photos}>
              {photos.map((p, i) => (
                <li key={p.id}>
                  <img src={p.url} alt={`ছবি ${bn(i + 1)}`} />
                  <button
                    type="button"
                    aria-label={`ছবি ${bn(i + 1)} বাদ দিন`}
                    onClick={() => void remove(p.id)}
                  >
                    <Icon name="close" size={20} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {photos.length < MOST ? (
            <FileButton
              busy={busy}
              onFiles={(files) => void add(files.slice(0, MOST - photos.length))}
            >
              ছবি যোগ করুন
            </FileButton>
          ) : null}
          {failed.length ? (
            <p className={styles.error} role="alert">
              ছবি খোলা গেল না। অন্য ছবি দিন।
            </p>
          ) : null}
          {photos.length ? (
            <label className={styles.tick}>
              <input
                name="agreed"
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
              />
              <span className={wrong === 'agreed' && !agreed ? styles.error : undefined}>
                ছবিতে যাঁরা আছেন, তাঁরা ছবি দিতে রাজি হয়েছেন
              </span>
            </label>
          ) : null}
          {send.isError ? (
            <p className={styles.error} role="alert">
              {isApiError(send.error) && send.error.code === 'idempotency_key_reused'
                ? 'আগের লেখাটি পৌঁছে গেছে। বদলানো লেখাটিও দিতে চাইলে আবার পাঠান।'
                : 'পাঠানো গেল না। লেখা ও ছবি এই ফোনে রয়ে গেছে, একটু পরে আবার চেষ্টা করুন।'}
            </p>
          ) : null}
          <button type="submit" className={styles.send} disabled={send.isPending || busy}>
            {send.isPending ? 'পাঠানো হচ্ছে' : 'পাঠান'}
          </button>
        </form>
      </section>
    </div>
  );
}

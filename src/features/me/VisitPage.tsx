// One district I have been to: since when it is on my list, my photos and a private note. Photos and
// note stay on this phone, each account's apart (src/lib/storage).
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import {
  atlasQueries,
  useApiClient,
  useAtlasIndex,
  useAtlasLost,
  useVisits,
  visitRequest,
  type AtlasDistrict,
} from '../../api/index.ts';
import { useWithAccount } from '../../auth/index.ts';
import { bn, formatDate } from '../../lib/format/index.ts';
import { HOME_PHOTO } from '../../lib/home-photo.ts';
import { useNote } from '../../lib/notes.ts';
import { href } from '../../lib/paths/index.ts';
import { usePageChrome } from '../../lib/shell/index.ts';
import { usePhotos, type ShownPhoto } from '../../lib/storage/use-photos.ts';
import { useStage } from '../../ui/atlas/AtlasProvider.tsx';
import { Stamp } from '../../ui/atlas/Stamp.tsx';
import type { Scene } from '../../ui/atlas/types.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Coming } from '../../ui/kit/Coming.tsx';
import { Confirm } from '../../ui/kit/Confirm.tsx';
import { FileButton } from '../../ui/kit/FileButton.tsx';
import { Title } from '../../ui/kit/Title.tsx';
import styles from './Visit.module.css';

/** Photos of one district: enough for a visit, and a phone's storage stays free. */
const MOST = 12;

export function VisitPage() {
  const { slug = '' } = useParams();
  const all = useAtlasIndex();
  const lost = useAtlasLost();
  if (!all) return <Coming what="জেলার পাতা" up={href.me()} {...lost} />;
  const d = all.bySlug.get(slug);
  if (!d)
    return (
      <>
        <Title>এই নামে জেলা নেই</Title>
        <Button kind="main" to={href.me()}>
          আমার দেখা জেলা
        </Button>
      </>
    );
  return <Visit key={d.id} d={d} />;
}

function Visit({ d }: { d: AtlasDistrict }) {
  const { seen, lost, home, set } = useVisits();
  const { data } = useQuery(atlasQueries.footprint(useApiClient()));
  const withAccount = useWithAccount();
  const [note, keep] = useNote(d.id);
  const { photos, busy, failed, add, remove } = usePhotos(`visit-${d.id}`);
  const been = !!seen?.has(d.id);
  const own = home === d.id;
  const since = data?.visits.find((v) => v.district_id === d.id)?.marked_at;

  const scene = useMemo<Scene>(
    () => ({ warm: [d.id], warmPoints: [d.id], soft: 0.4, haze: 0, base: 0.3, labels: 'none' }),
    [d.id],
  );
  useStage({ size: 'band', photo: d.picture?.src ?? HOME_PHOTO, scene, fit: [d.id], maxScale: 5 });
  usePageChrome({ title: d.name, up: href.me() });

  const room = MOST - (photos?.length ?? 0);
  return (
    <div className="cards">
      <section>
        <div className={styles.head}>
          <Stamp mark={d.mark} size={84} empty={!been} />
          <div>
            <Title>{d.name}</Title>
            <p className="small">
              {own
                ? 'এটি আপনার নিজের জেলা'
                : since
                  ? `তালিকায় আছে ${formatDate(since, 'bn')} থেকে`
                  : been
                    ? 'আপনার তালিকায় আছে'
                    : lost
                      ? 'আপনার তালিকা আসেনি, তাই সিল আছে কি না বলা যাচ্ছে না'
                      : 'এই জেলার সিল এখনো নেই'}
            </p>
          </div>
        </div>
        {seen && !been ? (
          <Button
            kind="main"
            wide
            icon="foot"
            onClick={() =>
              withAccount(
                'visit',
                () => set(d.id, true),
                () => visitRequest(d.id),
              )
            }
          >
            এখানে গিয়েছি
          </Button>
        ) : null}
      </section>

      {photos?.length ? (
        <Album photos={photos} name={d.name} onRemove={(id) => void remove(id)} />
      ) : null}

      <section>
        {photos && room > 0 ? (
          <FileButton
            kind={been && !photos.length ? 'main' : 'plain'}
            busy={busy}
            onFiles={(files) => void add(files.slice(0, room))}
          >
            ছবি যোগ করুন
          </FileButton>
        ) : photos ? (
          <p className="small">এক জেলায় {bn(MOST)}টি পর্যন্ত ছবি রাখা যায়।</p>
        ) : null}
        {failed.length ? (
          <p className={styles.error} role="alert">
            {failed.length > 1 ? `${bn(failed.length)}টি ছবি` : 'ছবিটি'} খোলা গেল না। অন্য ছবি দিন।
          </p>
        ) : null}
        <label className={styles.label} htmlFor="note">
          আমার নোট
        </label>
        <textarea
          id="note"
          className={styles.note}
          rows={5}
          maxLength={4000}
          value={note}
          placeholder="কার সঙ্গে দেখা হলো, কী মনে রাখবেন"
          onChange={(e) => keep(e.target.value)}
        />
        <p className="small">ছবি ও নোট শুধু এই ফোনে থাকে, শুধু আপনি দেখেন।</p>
      </section>

      <section>
        <h2>সহকর্মীদেরও জানাতে চান?</h2>
        <Button kind="text" to={href.share(d.slug)}>
          গল্প বা ছবি পাঠান
        </Button>{' '}
        <Button kind="text" to={href.district(d.slug)}>
          {d.name} জেলার পাতা
        </Button>
      </section>
    </div>
  );
}

/** One photo large, from edge to edge; the others wait in a row under it. */
function Album({
  photos,
  name,
  onRemove,
}: {
  photos: readonly ShownPhoto[];
  name: string;
  onRemove: (id: string) => void;
}) {
  const [chosen, setChosen] = useState<string>();
  const big = photos.find((p) => p.id === chosen) ?? photos[photos.length - 1]!;
  // One height for all, so that the row under it stays where the finger is.
  const tall = Math.min(1.25, Math.max(...photos.map((p) => p.height / p.width)));
  return (
    <section className="bare" aria-label="আমার ছবি">
      <div className={styles.big} style={{ paddingBottom: `${tall * 100}%` }}>
        <img src={big.url} alt={`${name}, আমার ছবি ${bn(photos.indexOf(big) + 1)}`} />
      </div>
      {photos.length > 1 ? (
        <ul className={styles.row}>
          {photos.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                aria-label={`ছবি ${bn(i + 1)}`}
                aria-pressed={p === big}
                onClick={() => setChosen(p.id)}
              >
                <img src={p.url} alt="" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <Confirm
        key={big.id}
        ask="ছবিটি এই ফোন থেকে মুছে যাবে।"
        yes="মুছে ফেলুন"
        onYes={() => onRemove(big.id)}
      >
        এই ছবি মুছুন
      </Confirm>
    </section>
  );
}

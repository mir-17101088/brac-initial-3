// What a colleague reports (BRAC's section 15): first the kind, then only the fields that kind needs.
// Text and file stay on this phone until they have gone. A page that leads here hands over what it is
// about in location.state: a centre, or a section.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router';
import {
  atlasQueries,
  isApiError,
  keyFor,
  meQuery,
  sendOnce,
  useApiClient,
  useAtlasIndex,
  useMyDistrict,
  type Schema,
} from '../../api/index.ts';
import { useWithAccount } from '../../auth/index.ts';
import { formatRelativeDate, toBnDigits } from '../../lib/format/index.ts';
import { dropPhotos, photosOf } from '../../lib/storage/photos.ts';
import { usePhotos } from '../../lib/storage/use-photos.ts';
import { useStage } from '../../ui/atlas/AtlasProvider.tsx';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Chips } from '../../ui/kit/Choice.tsx';
import { DistrictField } from '../../ui/kit/DistrictField.tsx';
import { FileButton } from '../../ui/kit/FileButton.tsx';
import { AreaField, Field, SelectField } from '../../ui/kit/form.tsx';
import { Title } from '../../ui/kit/Title.tsx';
import { clearDraft, EMPTY, onDraftGone, readDraft, writeDraft, type Draft } from './draft.ts';
import styles from './Contribute.module.css';

type Kind = Schema<'CorrectionKind'>;
type Section = Schema<'CorrectionSection'>;
const KINDS: readonly { id: Kind; label: string; ask: string }[] = [
  { id: 'mistake', label: 'ভুল আছে', ask: 'কী ভুল, ঠিকটা কী' },
  { id: 'missing', label: 'কিছু বাদ পড়েছে', ask: 'কী যোগ করতে হবে' },
  { id: 'idea', label: 'পরামর্শ আছে', ask: 'আপনার পরামর্শ' },
  { id: 'source', label: 'সূত্র আছে', ask: 'কোন তথ্যের সূত্র (না লিখলেও চলে)' },
];
/** The parts of a district page in their order; the ids are the keys of features/district/Soon.tsx. */
const SECTIONS: readonly { id: Section; name: string }[] = [
  { id: 'intro', name: 'জেলার পরিচিতি' },
  { id: 'picture', name: 'ছবি' },
  { id: 'video', name: 'ভিডিও' },
  { id: 'glance', name: 'একনজরে ব্র্যাক' },
  { id: 'office', name: 'কেন্দ্র বা অফিস' },
  { id: 'programmes', name: 'কর্মসূচি' },
  { id: 'reports', name: 'প্রতিবেদন' },
  { id: 'award', name: 'সেরা কর্মী' },
  { id: 'risk', name: 'দুর্যোগের ঝুঁকি' },
  { id: 'institutions', name: 'গুরুত্বপূর্ণ প্রতিষ্ঠান' },
  { id: 'initiatives', name: 'সরকারি উদ্যোগ' },
  { id: 'ngos', name: 'অন্যান্য এনজিও' },
  { id: 'contacts', name: 'জরুরি নম্বর' },
  { id: 'stay', name: 'থাকার জায়গা' },
  { id: 'places', name: 'দেখার জায়গা ও খাবার' },
  { id: 'story', name: 'সহকর্মীদের গল্প' },
  { id: 'other', name: 'অন্য কিছু' },
];
const sectionOf = (id: unknown): Section => SECTIONS.find((s) => s.id === id)?.id ?? 'other';
const STATUS: Record<Schema<'SentStatus'>, string> = {
  waiting: 'যাচাইয়ের অপেক্ষায়',
  accepted: 'গৃহীত',
  declined: 'নেওয়া হয়নি',
};
interface Handed {
  centre?: { id: string; name: string; code: string | null };
  section?: string;
}
const DEMO = import.meta.env.VITE_AUTH_ADAPTER === 'mock';
const PLACE = 'report-draft';
const TEN_MB = 10_485_760;
const scene = { labels: 'none', glow: 1 } as const;

/** The address as typed, with https:// where nothing stands before it; null when it is none. */
function linkOf(typed: string): string | null {
  const t = typed.trim();
  if (!t) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    return url.hostname.includes('.') ? url.href : null;
  } catch {
    return null;
  }
}

export function ContributePage() {
  const { slug } = useParams();
  const handed = (useLocation().state ?? {}) as Handed;
  const withAccount = useWithAccount();
  const api = useApiClient();
  const client = useQueryClient();
  const all = useAtlasIndex();
  const mine = useMyDistrict();
  const me = useQuery(meQuery(api)).data?.user;
  const query = atlasQueries.corrections(api);
  const sent = useQuery(query);
  const { photos = [], busy, failed, add, remove } = usePhotos(PLACE);
  const [draft, setDraft] = useState<Draft>(() => {
    const kept = readDraft();
    if (handed.centre) return { ...kept, kind: kept.kind ?? 'mistake', section: 'office' };
    if (handed.section)
      return { ...kept, kind: kept.kind ?? 'missing', section: sectionOf(handed.section) };
    return { ...kept, section: sectionOf(kept.section) };
  });
  const [chosen, setChosen] = useState('');
  const [tried, setTried] = useState(false);
  const [large, setLarge] = useState(false);
  useStage({ size: 'off', scene });

  /** The newest draft, also while something is on its way. */
  const latest = useRef(draft);
  const change = (next: Partial<Draft>) => {
    latest.current = { ...latest.current, ...next };
    setDraft(latest.current);
    writeDraft(latest.current);
  };
  // A report that waited for an account is sent from outside this page; the form empties with its draft.
  useEffect(
    () =>
      onDraftGone(() => {
        if (!latest.current.trace.key) return;
        latest.current = EMPTY;
        setDraft(EMPTY);
        setTried(false);
      }),
    [],
  );
  const { kind } = draft;
  const text = draft.text.trim();
  const link = linkOf(draft.link);
  // A suggestion is about the app; everything else is about a part of a district's page.
  const about = kind !== 'idea';
  const district =
    chosen || (slug && all?.bySlug.get(slug)?.id) || draft.district || mine?.id || '26';
  const centre = about && draft.section === 'office' ? handed.centre : undefined;
  const wrong = {
    text: text.length < 3 && (kind !== 'source' || text) ? 'দু-এক লাইনে লিখুন।' : undefined,
    link: !about
      ? undefined
      : link === null
        ? 'লিংকটি ঠিক নেই, আবার দেখে নিন।'
        : kind === 'source' && !link && !photos.length
          ? 'লিংক বা ফাইল, একটি দিন।'
          : undefined,
  };

  const report = (as: Kind, key: string, file_id?: string) => ({
    params: { header: { 'Idempotency-Key': key } },
    body: {
      kind: as,
      district_id: about ? district : null,
      section: about ? draft.section : null,
      text: text || null,
      ...(centre ? { service_point_id: centre.id } : {}),
      ...(about && link ? { source_url: link } : {}),
      ...(file_id ? { file_id } : {}),
    },
  });
  const send = useMutation({
    mutationFn: async (as: Kind) =>
      sendOnce(
        api,
        about ? (await photosOf(PLACE)).slice(0, 1) : [],
        'submission_attachment',
        latest.current.trace,
        (trace) => change({ trace }),
        (key, [file_id]) => api.post('/me/corrections', report(as, key, file_id)),
      ),
    onSuccess: async () => {
      clearDraft();
      latest.current = EMPTY;
      setDraft(EMPTY);
      setTried(false);
      await dropPhotos(PLACE);
      await client.invalidateQueries({ queryKey: query.queryKey });
    },
  });
  const ask = KINDS.find((k) => k.id === kind)?.ask ?? '';

  return (
    <div className="cards">
      <section>
        <Title>তথ্য জানান</Title>
        <p className={styles.lead}>কী জানাতে চান, বেছে নিন। যাচাইয়ের পর যোগ হবে।</p>
        <Chips
          label="কী জানাতে চান"
          options={KINDS}
          value={kind}
          onChange={(id) => {
            change({ kind: id });
            setTried(false);
            send.reset();
          }}
        />
        {kind ? (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setTried(true);
              const bad = wrong.link ? 'link' : wrong.text ? 'text' : null;
              if (bad) e.currentTarget.querySelector<HTMLElement>(`[name="${bad}"]`)?.focus();
              else if (!send.isPending)
                withAccount(
                  'send',
                  () => send.mutate(kind),
                  () => {
                    if (about && photos.length) return null;
                    const key = keyFor(latest.current.trace, (trace) => change({ trace }));
                    return { method: 'post', path: '/me/corrections', init: report(kind, key) };
                  },
                );
            }}
          >
            {about ? (
              <>
                <DistrictField
                  divisions={all?.atlas.divisions ?? []}
                  nameOf={(id) => all?.byId.get(id)?.name}
                  value={district}
                  onChange={(id) => {
                    setChosen(id);
                    change({ district: id });
                  }}
                />
                <SelectField
                  label="কোন অংশ"
                  value={draft.section}
                  onChange={(e) => change({ section: sectionOf(e.target.value) })}
                >
                  {SECTIONS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </SelectField>
              </>
            ) : null}
            {centre ? (
              <p className={styles.about}>
                কেন্দ্র:{' '}
                <span lang="en">
                  {centre.name}
                  {centre.code ? ` (${centre.code})` : ''}
                </span>
              </p>
            ) : null}
            <AreaField
              label={ask}
              name="text"
              rows={kind === 'source' ? 2 : 4}
              maxLength={2000}
              value={draft.text}
              error={tried ? wrong.text : undefined}
              onChange={(e) => change({ text: e.target.value })}
            />
            {about ? (
              <>
                <Field
                  label={kind === 'source' ? 'সূত্রের লিংক' : 'সূত্রের লিংক (থাকলে)'}
                  name="link"
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={2000}
                  value={draft.link}
                  error={tried ? wrong.link : undefined}
                  onChange={(e) => change({ link: e.target.value })}
                />
                <div className={styles.file}>
                  {photos[0] ? (
                    <p>
                      <span>{photos[0].name}</span>
                      <Button kind="text" onClick={() => void remove(photos[0]!.id)}>
                        বাদ দিন
                      </Button>
                    </p>
                  ) : (
                    <FileButton
                      accept="image/*,application/pdf"
                      many={false}
                      busy={busy}
                      onFiles={([file]) => {
                        const over = file?.type === 'application/pdf' && file.size > TEN_MB;
                        setLarge(over);
                        if (file && !over) void add([file]);
                      }}
                    >
                      ছবি বা পিডিএফ দিন
                    </FileButton>
                  )}
                  {large || failed.length ? (
                    <p className={styles.error} role="alert">
                      {large
                        ? 'ফাইলটি ১০ এমবির বেশি। ছোট ফাইল দিন।'
                        : 'ফাইলটি খোলা গেল না। অন্য ফাইল দিন।'}
                    </p>
                  ) : null}
                </div>
              </>
            ) : null}
            {send.isError ? (
              <p className={styles.error} role="alert">
                {isApiError(send.error) && send.error.code === 'idempotency_key_reused'
                  ? 'আগের লেখাটি পৌঁছে গেছে। বদলানো লেখাটিও দিতে চাইলে আবার জমা দিন।'
                  : 'জমা হয়নি। লেখাটি রয়ে গেছে, একটু পরে আবার চেষ্টা করুন।'}
              </p>
            ) : null}
            <button type="submit" className={styles.send} disabled={send.isPending || busy}>
              {send.isPending ? 'জমা হচ্ছে' : 'জমা দিন'}
            </button>
            <p className={cx('small', styles.who)}>
              {me && me.id !== 'guest'
                ? `এই নামে যাবে: ${me.name}, পিন ${toBnDigits(me.pin)}`
                : 'জমা দেওয়ার সময় সাইন ইন করতে হবে।'}
            </p>
          </form>
        ) : null}
        {send.isSuccess && !kind ? (
          <p className={styles.done} role="status">
            জমা হয়েছে, ধন্যবাদ।
            {DEMO ? ' এটি নমুনা সংস্করণ, তাই লেখাটি ব্র্যাকের কাছে যায়নি।' : ''}
          </p>
        ) : null}
      </section>

      {sent.data?.items.length ? (
        <section aria-labelledby="sent">
          <h2 id="sent">আমার জমা দেওয়া</h2>
          <ul className={styles.sent}>
            {sent.data.items.map((c) => (
              <li key={c.id}>
                {c.text ? <p>{c.text}</p> : null}
                {c.source_url ? <p lang="en">{c.source_url}</p> : null}
                <small>
                  {[
                    KINDS.find((k) => k.id === c.kind)?.label,
                    c.district_id && all?.byId.get(c.district_id)?.name,
                    SECTIONS.find((s) => s.id === c.section)?.name,
                    c.file_name && 'ফাইলসহ',
                    formatRelativeDate(c.created_at, 'bn'),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </small>
                <b>{STATUS[c.status]}</b>
                {c.note ? <p>{c.note}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : sent.isError ? (
        <Button kind="text" onClick={() => void sent.refetch()}>
          আগের জমাগুলো আসেনি, আবার চেষ্টা করুন
        </Button>
      ) : null}
    </div>
  );
}

// What BRAC has where: choosing a kind of centre lights those centres on the country above, and the
// number there changes with it (HomePage.tsx). The row stands in the first screen on every phone
// (homeHeight in AtlasProvider.tsx), so the change is always in view.
import { useAtlasIndex, type AtlasIndex } from '../../api/index.ts';
import { districtsWith, kindFact } from '../../lib/brac-facts.ts';
import { bn, formatDate } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Chips } from '../../ui/kit/Choice.tsx';
import { Source } from '../../ui/kit/Source.tsx';
import styles from './Home.module.css';

const ALL = 'all';

/** The largest first, "other" last. */
const inOrder = ({ atlas }: AtlasIndex) =>
  [...atlas.point_types].sort(
    (a, b) => Number(a.id === 'other') - Number(b.id === 'other') || b.count - a.count,
  );

export function Kinds({
  kind,
  onChange,
}: {
  kind: string | undefined;
  onChange: (kind: string | undefined) => void;
}) {
  const all = useAtlasIndex();
  // Before the data: the heading and "all" stand already, as in index.html.
  const kinds = all ? inOrder(all) : [];
  const shown = kinds.find((k) => k.id === kind);
  const about = shown && kindFact(shown.id);
  return (
    <section className={styles.kinds} aria-labelledby="kinds">
      <h2 id="kinds" className="vh">
        কোন কেন্দ্র কোথায়?
      </h2>
      <Chips
        rail
        label="কেন্দ্রের ধরন"
        value={shown?.id ?? ALL}
        onChange={(id) => onChange(id === ALL ? undefined : id)}
        options={[{ id: ALL, label: 'সব' }, ...kinds.map((k) => ({ id: k.id, label: k.name }))]}
      />
      <div className={styles.kindText} aria-live="polite">
        {all && shown ? (
          <>
            <p>
              <b>{shown.name}</b>: {bn(districtsWith(shown.id, all.atlas.districts))} জেলায়{' '}
              {bn(shown.count)}টি। {about?.text}
            </p>
            {about ? <Source of={[about]} /> : null}
            <div className={styles.kindLinks}>
              <Button kind="text" to={href.map(shown.id)}>
                মানচিত্রে দেখুন
              </Button>
              {about ? (
                <Button kind="text" to={href.brac(about.id)}>
                  আরও জানুন
                </Button>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <p>একটি ধরন বেছে নিন। মানচিত্রে শুধু সেই কেন্দ্রগুলো জ্বলবে।</p>
            {all ? (
              <p className="small">
                সূত্র: ব্র্যাকের কেন্দ্রের তালিকা, হালনাগাদ {formatDate(all.atlas.updated_at, 'bn')}
              </p>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}

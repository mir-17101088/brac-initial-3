// Where I have been: an album with one stamp per district, division by division.
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useAtlasIndex, useAtlasLost, useVisits, type AtlasDistrict } from '../../api/index.ts';
import { bn, count } from '../../lib/format/index.ts';
import { useNotes } from '../../lib/notes.ts';
import { HOME_PHOTO } from '../../lib/home-photo.ts';
import { href } from '../../lib/paths/index.ts';
import { useAtlas, useStage } from '../../ui/atlas/AtlasProvider.tsx';
import { MapButtons } from '../../ui/atlas/MapButtons.tsx';
import { Stamp } from '../../ui/atlas/Stamp.tsx';
import type { Scene } from '../../ui/atlas/types.ts';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Coming } from '../../ui/kit/Coming.tsx';
import { Title } from '../../ui/kit/Title.tsx';
import styles from './Me.module.css';

export function MePage() {
  const all = useAtlasIndex();
  const { engine } = useAtlas();
  const atlasLost = useAtlasLost();
  const { seen, lost, again, home, set } = useVisits();
  const [adding, setAdding] = useState(false);
  /** The stamp that has just landed. */
  const [fresh, setFresh] = useState<string>();
  const notes = useNotes();

  const scene = useMemo<Scene>(() => {
    const mine = Array.from(seen ?? []);
    return {
      warm: mine,
      warmPoints: mine,
      soft: 0.28,
      haze: 0.1,
      base: 0.3,
      labels: adding ? 'district' : 'none',
    };
  }, [seen, adding]);

  const toggle = (d: AtlasDistrict) => {
    if (!seen || d.id === home) return;
    const add = !seen.has(d.id);
    set(d.id, add);
    setFresh(add ? d.id : undefined);
    if (add) engine?.burst(d.label[0]!, d.label[1]!);
  };
  useStage({
    photo: HOME_PHOTO,
    size: adding ? 'page' : 'band',
    scene,
    mode: adding ? 'full' : 'none',
    on: {
      tap: ({ district }) => {
        const d = district && all?.byId.get(district);
        if (d && adding) toggle(d);
      },
    },
  });

  if (!all || !seen)
    return (
      <Coming
        what="আপনার তালিকা"
        why="আপনার ঘোরা জেলার তালিকা ব্যক্তিগত, তাই ফোনে রাখা হয় না। ইন্টারনেট এলে দেখা যাবে।"
        up={href.home()}
        failed={lost || atlasLost.failed}
        again={() => {
          if (lost) again();
          if (!all) atlasLost.again();
        }}
      />
    );
  const n = seen.size;
  // The album opens at the newest stamp, then the fullest pages. While adding, nothing changes
  // place under a finger. The server lists visits newest first.
  const got = (ids: readonly string[]) => ids.filter((id) => seen.has(id)).length;
  const newest = Array.from(seen)[0];
  const has = (ids: readonly string[]) => Number(!!newest && ids.includes(newest));
  const divisions = adding
    ? all.atlas.divisions
    : all.atlas.divisions
        .slice()
        .sort(
          (a, b) =>
            has(b.district_ids) - has(a.district_ids) || got(b.district_ids) - got(a.district_ids),
        );
  const withNotes = all.atlas.districts.filter((d) => notes[d.id]);

  const head = (
    <div className={cx(styles.head, adding && styles.sticky)}>
      <div>
        <Title>
          {adding ? (
            'কোথায় কোথায় গিয়েছেন?'
          ) : n ? (
            <>
              <b className="num">{bn(n)}</b> জেলায় গিয়েছি
            </>
          ) : (
            'এখনো কোনো সিল নেই'
          )}
        </Title>
        <p className="small" aria-live="polite">
          {adding
            ? `মানচিত্রে বা সিলে চাপ দিন। এ পর্যন্ত ${count(n)}।`
            : n === 64
              ? 'সব জেলায় যাওয়া শেষ!'
              : n
                ? `আরও ${count(64 - n)} বাকি`
                : 'যেসব জেলায় গিয়েছেন, যোগ করে নিন।'}
        </p>
      </div>
      {adding ? (
        <Button kind="main" onClick={() => setAdding(false)}>
          হয়ে গেছে
        </Button>
      ) : null}
    </div>
  );
  return (
    <div className={cx(styles.me, 'cards')}>
      {adding ? <MapButtons /> : null}
      {adding ? (
        head
      ) : (
        <section>
          {head}{' '}
          <Button
            kind="main"
            wide
            icon="plus"
            onClick={() => {
              setAdding(true);
              window.scrollTo(0, 0);
            }}
          >
            জেলা যোগ করুন
          </Button>
        </section>
      )}

      {divisions.map((v) => {
        const list = v.district_ids
          .map((id) => all.byId.get(id)!)
          .sort(
            (a, b) =>
              (adding
                ? 0
                : Number(b.id === newest) - Number(a.id === newest) ||
                  Number(seen.has(b.id)) - Number(seen.has(a.id))) ||
              a.name.localeCompare(b.name, 'bn'),
          );
        const full = got(v.district_ids) === list.length;
        return (
          <section key={v.id} aria-labelledby={`v${v.id}`} className={cx(full && styles.full)}>
            <h2 id={`v${v.id}`}>
              {v.name}{' '}
              <small>
                {full ? 'সব জেলায় যাওয়া শেষ' : `${bn(got(v.district_ids))}/${bn(list.length)}`}
              </small>
            </h2>
            <ul className={cx(styles.album, adding && styles.wrap)}>
              {list.map((d) => {
                const been = seen.has(d.id);
                const face = (
                  <>
                    <Stamp
                      key={String(been)}
                      mark={d.mark}
                      size={84}
                      empty={!been}
                      fresh={fresh === d.id}
                    />
                    {d.name}
                  </>
                );
                return (
                  <li key={d.id} className={cx(been && styles.been)}>
                    {adding ? (
                      <button type="button" aria-pressed={been} onClick={() => toggle(d)}>
                        {face}
                      </button>
                    ) : (
                      <Link to={been ? href.visit(d.slug) : href.district(d.slug)}>{face}</Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {withNotes.length && !adding ? (
        <section aria-labelledby="notes">
          <h2 id="notes">আমার নোট</h2>
          <ul className={styles.notes}>
            {withNotes.map((d) => (
              <li key={d.id}>
                <Link to={href.visit(d.slug)}>
                  <b>{d.name}</b>
                  {notes[d.id]}
                </Link>
              </li>
            ))}
          </ul>
          <p className="small">নোট শুধু এই ফোনে থাকে।</p>
        </section>
      ) : null}
      {adding ? null : (
        <section>
          <h2>কিছু জানেন, যা এখানে নেই?</h2>
          <Button kind="text" to={href.stories()}>
            সহকর্মীদের গল্প
          </Button>{' '}
          <Button kind="text" to={href.contribute()}>
            ভুল বা নতুন তথ্য জানান
          </Button>
        </section>
      )}
    </div>
  );
}

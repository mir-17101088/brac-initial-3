import { useLayoutEffect, useRef, useState } from 'react';
import type { AtlasDistrict, Place } from '../../api/index.ts';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Credits } from '../../ui/kit/Credits.tsx';
import type { Guide } from './DistrictPage.tsx';
import { Known, Told } from './Known.tsx';
import { Soon } from './Soon.tsx';
import { Upazilas } from './Upazilas.tsx';
import styles from './District.module.css';

/** Sections 1 and 2: BRAC's introduction, or what the map and public sources say until it comes. */
export function About({
  d,
  g,
  place,
  mine,
}: {
  d: AtlasDistrict;
  g: Guide | undefined;
  place: Place | undefined;
  mine: AtlasDistrict | undefined;
}) {
  return (
    <>
      {g ? (
        <section>
          {g.rivers.length ? (
            <>
              <h3>নদ-নদী</h3>
              <p className={styles.flow}>{g.rivers.join(', ')}</p>
            </>
          ) : null}
          <Intro text={g.intro} />
          {g.portal_url ? (
            <div className={styles.rows}>
              <p>
                <span>জেলা তথ্য বাতায়ন</span>
                <Button kind="text" to={g.portal_url}>
                  {g.portal_url.replace(/^https?:\/\/(www\.)?/, '')}
                </Button>
              </p>
            </div>
          ) : null}
        </section>
      ) : (
        <>
          <Known d={d} place={place} mine={mine} />
          <Told title="জানেন কি?" facts={place?.facts.filter((f) => f.part === 'people') ?? []} />
        </>
      )}
      <Upazilas d={d} />
      <Soon d={d} missing={[!g && 'intro', d.picture ? 'video' : 'picture']} />
      {d.picture ? (
        <Credits rows={[{ name: d.name, credit: d.picture.credit, sample: d.picture.sample }]} />
      ) : null}
    </>
  );
}

/** Three lines of BRAC's text, the rest when asked for. */
function Intro({ text }: { text: string }) {
  const p = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const el = p.current;
    if (el && !open) setCut(el.scrollHeight > el.clientHeight + 2);
  }, [text, open]);
  return (
    <div className={styles.intro}>
      <p ref={p} className={cx(styles.prose, !open && styles.short)}>
        {text}
      </p>
      {cut ? (
        <Button kind="text" expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'কম দেখান' : 'আরও পড়ুন'}
        </Button>
      ) : null}
    </div>
  );
}

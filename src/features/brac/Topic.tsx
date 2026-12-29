// One part of BRAC's work: what it is, its figure with year and source, where its centres stand,
// and the way to the next one. The map above shows the centres or the district it is about.
import { useRef } from 'react';
import { Link, useNavigate } from 'react-router';
import { kindsFor, type Fact } from '../../lib/brac-facts.ts';
import { href } from '../../lib/paths/index.ts';
import { usePageChrome } from '../../lib/shell/index.ts';
import { useSwipe } from '../../lib/use-swipe.ts';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Icon } from '../../ui/kit/Icon.tsx';
import large from '../../ui/kit/Large.module.css';
import { PhotoPlace } from '../../ui/kit/PhotoPlace.tsx';
import { Source } from '../../ui/kit/Source.tsx';
import { Title } from '../../ui/kit/Title.tsx';
import { moreOn, neighbours, PLACES } from './chapters.ts';
import { useTold } from './use-told.ts';
import styles from './Brac.module.css';

export function Topic({ f }: { f: Fact }) {
  const [kind] = kindsFor(f.id);
  const place = PLACES[f.id];
  const told = useTold({ ...(kind ? { kind } : {}), ...(place ? { place } : {}) });
  const navigate = useNavigate();
  const page = useRef<HTMLElement>(null);
  const more = moreOn(f.id);
  const near = neighbours(f);
  // One after the other they are one visit: Back leads out, not through all of them again.
  useSwipe(
    page,
    (dir) => {
      const to = dir > 0 ? near?.after : near?.before;
      if (to) void navigate(href.brac(to.id), { replace: true });
    },
    !!near,
  );
  usePageChrome({ title: f.title, up: href.brac() });

  return (
    <article ref={page} className={cx(large.large, styles.topic)}>
      <Title>{f.title}</Title>
      <p>{f.text}</p>
      {/* A milestone's figure is its year, which the sentence has already. */}
      {f.value && f.value !== f.year ? <p className={styles.figure}>{f.value}</p> : null}
      <Source of={[f]} />
      <PhotoPlace id={`brac-${f.id}`} />
      {told ? (
        <section className={styles.where}>
          <p>{told.line}</p>
          <Button kind="main" wide to={href.map(told.id)}>
            মানচিত্রে দেখুন
          </Button>
        </section>
      ) : null}
      {more.length ? (
        <section className={styles.more}>
          <ul>
            {more.map((m) => (
              <li key={m.id}>{m.text}</li>
            ))}
          </ul>
          <Source of={more} />
        </section>
      ) : null}
      {near ? (
        <Link to={href.brac(near.after.id)} replace className={styles.next}>
          <span>
            <span className="small">{f.topic === 'field' ? 'পরের কাজ' : 'পরের উদ্যোগ'}</span>
            <b>{near.after.title}</b>
          </span>
          <Icon name="right" />
        </Link>
      ) : null}
    </article>
  );
}

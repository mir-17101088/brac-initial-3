// The story of BRAC in short steps: the years on the map, the founder, whom it reaches, its work,
// its enterprises, its values, and where all of it was read.
import { Link } from 'react-router';
import { fact, factsOf, type Fact } from '../../lib/brac-facts.ts';
import { href } from '../../lib/paths/index.ts';
import { useWide } from '../../lib/use-wide.ts';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Fold } from '../../ui/kit/Fold.tsx';
import large from '../../ui/kit/Large.module.css';
import { People } from '../../ui/kit/People.tsx';
import { PhotoPlace } from '../../ui/kit/PhotoPlace.tsx';
import { Source, SourceLink } from '../../ui/kit/Source.tsx';
import { Shelf } from './Shelf.tsx';
import { ENTERPRISES, FIELDS, moreOn, YEARS } from './chapters.ts';
import { Years } from './Years.tsx';
import styles from './Brac.module.css';

const FOUNDER = fact('founder');
const TURN = fact('abed-1970');
const TESTS = fact('tb-tests');
const BIRTHS = fact('safe-delivery');
const SO_FAR = [fact('students-total'), fact('graduated-families'), fact('world-reach')];
const VISION = fact('vision');
const VALUES = factsOf('value').filter((f) => f.id.startsWith('value-'));

/** Every page that the story and its topics were read on, once. */
const SHOWN: readonly Fact[] = [
  ...YEARS.flatMap((s) => s.facts),
  FOUNDER,
  ...moreOn('founder'),
  TESTS,
  BIRTHS,
  ...SO_FAR,
  ...[...FIELDS, ...ENTERPRISES].flatMap((f) => [f, ...moreOn(f.id)]),
  VISION,
  ...VALUES,
];
const SOURCES = [...new Map(SHOWN.map((f) => [f.source, f.url]))];

export function Story({ at, onStep }: { at: number; onStep: (at: number) => void }) {
  // On a phone the header has the title, so that the year comes first. A computer's header has none.
  const wide = useWide();
  return (
    <div className={cx(large.large, styles.story)}>
      <h1 className={wide ? undefined : 'vh'}>ব্র্যাকের গল্প</h1>
      <Years at={at} onStep={onStep} />

      <section>
        <PhotoPlace id="brac-founder" />
        <h2>{FOUNDER.text}</h2>
        <p>{TURN.text}</p>
        <Button kind="text" to={href.brac(FOUNDER.id)}>
          তাঁর জীবনের কথা
        </Button>
      </section>

      <section className={styles.reach}>
        <h2>{TESTS.text}</h2>
        <People of={10} lit={9} />
        <div className={styles.births}>
          <People of={4} lit={1} babies />
          <p>{BIRTHS.text}</p>
        </div>
        <ul>
          {SO_FAR.map((f) => (
            <li key={f.id}>{f.text}</li>
          ))}
        </ul>
        <Source of={[TESTS, BIRTHS, ...SO_FAR]} />
      </section>

      <section>
        <h2>ব্র্যাক কী কী কাজ করে?</h2>
        <ul className={styles.names}>
          {FIELDS.map((f) => (
            <li key={f.id}>
              <Link to={href.brac(f.id)}>
                <span>{f.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>সামাজিক উদ্যোগ</h2>
        <Shelf />
      </section>

      <section>
        <h2>{VISION.title}</h2>
        <p>{VISION.text}</p>
      </section>

      <section>
        <h2>চার মূল্যবোধ</h2>
        <ul className={styles.values}>
          {VALUES.map((f) => (
            <li key={f.id}>{f.title}</li>
          ))}
        </ul>
        <Source of={[VISION, ...VALUES]} />
      </section>

      <Fold title="সব সূত্র">
        <ul className={cx(styles.sources, 'small')}>
          {SOURCES.map(([source, url]) => (
            <li key={source}>
              <SourceLink source={source} url={url} />
            </li>
          ))}
        </ul>
      </Fold>
    </div>
  );
}

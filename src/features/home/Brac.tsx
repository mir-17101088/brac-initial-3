// What BRAC is, on home itself: how it began, how many it reaches now, and with what work. The
// words and figures are BRAC's own (lib/brac-facts.ts).
import { Link } from 'react-router';
import { fact } from '../../lib/brac-facts.ts';
import { href } from '../../lib/paths/index.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Icon } from '../../ui/kit/Icon.tsx';
import { People } from '../../ui/kit/People.tsx';
import { PhotoPlace } from '../../ui/kit/PhotoPlace.tsx';
import { Source } from '../../ui/kit/Source.tsx';
import styles from './Home.module.css';

const BEGAN = fact('founded');
const NOW = fact('one-in-seven');
/** Six of its fields, all counted for the same year in the same report. */
const FIELDS = [
  'microfinance',
  'health',
  'education',
  'ultra-poor-graduation',
  'migration',
  'disaster',
].map(fact);

export function Brac() {
  return (
    <section className={styles.brac} aria-labelledby="brac">
      <h2 id="brac">{BEGAN.text}</h2>
      <p>{fact('founder').text}</p>
      <PhotoPlace id="home-brac" />
      <People of={7} lit={1} />
      <h2 id="now">{NOW.text}</h2>
      <ul className={styles.fields} aria-labelledby="now">
        {FIELDS.map((f) => (
          <li key={f.id}>
            <Link to={href.brac(f.id)}>
              <b>{f.title}</b>
              <span>{f.value}</span>
              <Icon name="right" size={20} />
            </Link>
          </li>
        ))}
      </ul>
      <Source of={[BEGAN, NOW, ...FIELDS]} />
      <Button wide to={href.brac()}>
        ব্র্যাকের গল্প দেখুন
      </Button>
    </section>
  );
}

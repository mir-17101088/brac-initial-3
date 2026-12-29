// What we know of a district without BRAC's text: rows measured on the map, and facts from public
// sources, each beside the page it was read on.
import type { AtlasDistrict, Place, PlaceFact } from '../../api/index.ts';
import { bn } from '../../lib/format/index.ts';
import { awayOf, listed } from './facts.ts';
import styles from './District.module.css';

/** The introduction while BRAC's own is on its way. */
export function Known({
  d,
  place,
  mine,
}: {
  d: AtlasDistrict;
  place: Place | undefined;
  mine: AtlasDistrict | undefined;
}) {
  const away = mine?.slug === 'dhaka' ? undefined : awayOf(d, mine);
  const rows: [string, string][] = [];
  if (place?.dhaka) rows.push(['ঢাকা থেকে', `~${bn(place.dhaka.km)} কিমি ${place.dhaka.side}`]);
  if (away) rows.push(['আপনার জেলা থেকে', away]);
  if (place?.rivers.length) rows.push(['বড় নদী', listed(place.rivers)]);
  if (place && place.rail !== null) rows.push(['রেলপথ', place.rail ? 'আছে' : 'নেই']);
  if (place?.border) rows.push(['সীমান্ত', 'অন্য দেশের সঙ্গে সীমানা আছে']);
  if (!rows.length) return null;
  return (
    <section aria-labelledby="known">
      <h3 id="known">জেলাটি কোথায়, কেমন</h3>
      <dl className={styles.known}>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="small">
        মানচিত্র থেকে নেওয়া।{place?.dhaka || away ? ' দূরত্ব সোজা পথে।' : ''}
      </p>
    </section>
  );
}

export function Told({ title, facts }: { title: string; facts: readonly PlaceFact[] }) {
  if (!facts.length) return null;
  return (
    <section>
      <h3>{title}</h3>
      <ul className={styles.told}>
        {facts.map((f) => (
          <li key={f.text}>
            {f.text}{' '}
            <a href={f.url} target="_blank" rel="noreferrer">
              <small>{f.source}</small>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

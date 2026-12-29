// Ways into a district: by photo, or by name, one division at a time. (The landscapes, haor, coast
// and hills, are a choice on the map.)
import { useState } from 'react';
import { Link } from 'react-router';
import { useAtlasIndex, useMyDistrict } from '../../api/index.ts';
import { href } from '../../lib/paths/index.ts';
import { DistrictPicture } from '../../ui/atlas/DistrictPicture.tsx';
import { Chips } from '../../ui/kit/Choice.tsx';
import { Credits } from '../../ui/kit/Credits.tsx';
import styles from './Home.module.css';

export function Browse() {
  const all = useAtlasIndex();
  const mine = useMyDistrict();
  const [chosen, setChosen] = useState<string>();
  if (!all) return null;
  const { atlas, byId, division } = all;
  const photos = atlas.districts.filter((d) => d.picture);
  const open = chosen ?? mine?.division_id ?? '30';
  const names = (atlas.divisions.find((v) => v.id === open)?.district_ids ?? [])
    .map((id) => byId.get(id)!)
    .sort((a, b) => a.name.localeCompare(b.name, 'bn'));

  return (
    <>
      <section className={styles.bare} aria-labelledby="photos">
        <h2 id="photos" className={styles.quiet}>
          ছবিতে জেলা
        </h2>
        <ul className={styles.photos}>
          {photos.map((d) => (
            <li key={d.id}>
              <Link to={href.district(d.slug)}>
                <DistrictPicture id={d.id} photo={d.picture?.src} height={176} />
                {d.name}
              </Link>
            </li>
          ))}
        </ul>
        <Credits
          rows={photos.map((d) => ({
            name: d.name,
            credit: d.picture?.credit ?? '',
            sample: !!d.picture?.sample,
          }))}
        />
      </section>

      <section className="card" aria-labelledby="all">
        <h2 id="all" className={styles.quiet}>
          সব জেলা
        </h2>
        <Chips
          rail
          label="বিভাগ"
          value={open}
          onChange={setChosen}
          options={atlas.divisions.map((v) => ({ id: v.id, label: v.name }))}
        />
        <ul className={styles.names} aria-label={`${division.get(open)} বিভাগ`}>
          {names.map((d) => (
            <li key={d.id}>
              <Link to={href.district(d.slug)}>{d.name}</Link>
            </li>
          ))}
        </ul>
      </section>
      <p className={`small ${styles.osm ?? ''}`}>
        মানচিত্রের নদী ও পথ: ©{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap
        </a>
      </p>
    </>
  );
}

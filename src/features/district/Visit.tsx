import { useMemo } from 'react';
import type { AtlasDistrict, Place } from '../../api/index.ts';
import { formatPhone, toBnDigits } from '../../lib/format/index.ts';
import { StillMap } from '../../ui/atlas/StillMap.tsx';
import type { View } from '../../ui/atlas/types.ts';
import { cx } from '../../ui/cx.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { Credits } from '../../ui/kit/Credits.tsx';
import { Icon, type IconName } from '../../ui/kit/Icon.tsx';
import { Picture } from '../../ui/kit/Picture.tsx';
import type { Guide } from './DistrictPage.tsx';
import { Told } from './Known.tsx';
import { Soon } from './Soon.tsx';
import { wayTo } from './way.ts';
import styles from './District.module.css';

const MODE: Record<Guide['routes'][number]['mode'], { name: string; icon: IconName }> = {
  road: { name: 'সড়কপথে', icon: 'bus' },
  rail: { name: 'ট্রেনে', icon: 'train' },
  river: { name: 'নৌপথে', icon: 'ferry' },
};
/** Short codes like 999 are not international numbers. */
const call = (phone: string) =>
  formatPhone(phone, 'bn') ?? { display: toBnDigits(phone), href: `tel:${phone}` };

/** The one number that is right in every district. */
const NATIONAL: Pick<Guide['contacts'][number], 'label' | 'phone'>[] = [
  { label: 'জাতীয় জরুরি সেবা', phone: '999' },
];

/** Sections 11 and 12. */
export function Visit({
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
  const photos = [...(g?.places ?? []), ...(g?.foods ?? [])].filter((x) => x.photo);
  const see = g ? [] : (place?.facts.filter((f) => f.part === 'see') ?? []);
  const way = wayTo(d, mine);
  return (
    <>
      <section>
        <h3>জরুরি নম্বর</h3>
        <ul className={styles.calls}>
          {(g?.contacts ?? NATIONAL).map((c, i) => {
            const phone = call(c.phone);
            // The one number to know by heart is a short one.
            const short = i === 0 && c.phone.length < 5;
            return (
              <li key={c.label}>
                <a href={phone.href} className={cx(short && styles.short)}>
                  <span>{c.label}</span>
                  <b className={short ? 'num' : styles.phone}>{phone.display}</b>
                  <i className={cx(styles.dial, short && styles.now)}>
                    <Icon name="phone" />
                  </i>
                </a>
              </li>
            );
          })}
        </ul>
        {g?.contacts_note ? <p className="small">{g.contacts_note}</p> : null}
      </section>
      <section>
        <h3>কীভাবে যাবেন</h3>
        {g?.routes.length ? (
          <ul className={styles.ways}>
            {g.routes.map((r) => (
              <li key={r.mode + r.stops.join()}>
                <Icon name={MODE[r.mode].icon} size={22} />
                <div>
                  <b>{MODE[r.mode].name}</b>
                  <ol>
                    {r.stops.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                  {r.operators.length ? <p className="small">{r.operators.join(', ')}</p> : null}
                  {r.note ? <p className="small">{r.note}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        <Button icon="route" wide to={way.to}>
          {way.from} থেকে পথ দেখুন
        </Button>
      </section>
      {g?.stay.length ? (
        <section>
          <h3>কোথায় থাকবেন</h3>
          <div className={styles.rows}>
            {g.stay.map((s) => (
              <p key={s.name}>
                <span>{s.name}</span>
                <span className="small">{s.owner === 'government' ? 'সরকারি' : 'বেসরকারি'}</span>
              </p>
            ))}
          </div>
        </section>
      ) : null}
      <Told title="দেখার জায়গা ও খাবার" facts={see} />

      {g?.places.length ? (
        <section className="bare">
          <h3>দেখার জায়গা</h3>
          <ul className={styles.places}>
            {g.places
              .slice()
              .sort((a, b) => Number(!!b.photo) - Number(!!a.photo))
              .map((p) => (
                <li key={p.name}>
                  {p.photo ? (
                    <Picture src={p.photo.src} ratio={118} />
                  ) : (
                    <Where d={d.id} upazila={p.upazila_id} />
                  )}
                  <b>{p.name}</b>
                  <small>{p.where}</small>
                  <p>{p.text}</p>
                </li>
              ))}
          </ul>
        </section>
      ) : null}

      {g?.foods.length ? (
        <section className="bare">
          <h3>খাবার ও কেনাকাটা</h3>
          {g.foods.map((f) => (
            <figure key={f.name} className={styles.food}>
              {f.photo ? <Picture src={f.photo.src} ratio={56} /> : null}
              <figcaption>
                <b>{f.name}</b>
                <p>{f.text}</p>
                {f.where ? <p className="small">{f.where}</p> : null}
              </figcaption>
            </figure>
          ))}
        </section>
      ) : null}
      <Soon
        d={d}
        missing={[
          !g && 'contacts',
          !g?.stay.length && 'stay',
          !g?.places.length && !see.length && 'places',
        ]}
      />
      <Credits
        rows={photos.map((x) => ({
          name: x.name,
          credit: x.photo!.credit,
          sample: x.photo!.sample,
        }))}
      />
    </>
  );
}

/** No photo yet: the upazila where the place is, on a small map. */
function Where({ d, upazila }: { d: string; upazila: string | null }) {
  const view = useMemo<View>(
    () => ({
      fit: [d],
      pad: { t: 16, b: 16, l: 12, r: 12 },
      scene: {
        only: [d],
        focus: d,
        quiet: true,
        dim: 0,
        haze: 0,
        base: 0.8,
        points: () => false,
        labels: 'none',
        upazilas: upazila ? [upazila] : [],
      },
    }),
    [d, upazila],
  );
  return <StillMap view={view} className={styles.where} />;
}

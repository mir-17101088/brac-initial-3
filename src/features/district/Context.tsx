import { useMemo } from 'react';
import { useAtlasIndex, type AtlasDistrict, type Place } from '../../api/index.ts';
import { StillMap } from '../../ui/atlas/StillMap.tsx';
import type { View } from '../../ui/atlas/types.ts';
import { cx } from '../../ui/cx.ts';
import { Credits } from '../../ui/kit/Credits.tsx';
import { Fold } from '../../ui/kit/Fold.tsx';
import { Picture } from '../../ui/kit/Picture.tsx';
import type { Guide } from './DistrictPage.tsx';
import { landOf } from './facts.ts';
import { Told } from './Known.tsx';
import { Soon } from './Soon.tsx';
import styles from './District.module.css';

const LEVEL = ['কম', 'মাঝারি', 'বেশি', 'খুব বেশি'];

interface ContextProps {
  d: AtlasDistrict;
  g: Guide | undefined;
  place: Place | undefined;
  hazard: number;
  onHazard: (i: number) => void;
  wide: boolean;
}

/** Sections 7 to 10. */
export function Context({ d, g, place, hazard, onHazard, wide }: ContextProps) {
  const all = useAtlasIndex();
  const land = g || !all ? undefined : landOf(d, all.atlas);
  const now = g?.risk?.hazards[hazard];
  const view = useMemo<View>(
    () => ({
      fit: [d.id],
      pad: { t: 14, b: 14, l: 14, r: 14 },
      scene: {
        only: [d.id],
        focus: d.id,
        quiet: true,
        labels: 'upazila',
        dim: 0,
        haze: 0,
        base: 0.8,
        points: () => false,
        upazilas: now?.upazila_ids ?? [],
      },
    }),
    [d.id, now],
  );
  const photos = g?.institutions.filter((x) => x.photo) ?? [];
  return (
    <>
      {land ? (
        <section>
          <h3>{land.name}</h3>
          <p>{land.text}</p>
          <p className="small">সূত্র: {land.source}</p>
        </section>
      ) : null}
      {g ? null : (
        <Told
          title="জেলার কাজ-কারবার"
          facts={place?.facts.filter((f) => f.part === 'work') ?? []}
        />
      )}
      {g?.risk ? (
        <section>
          <h3>দুর্যোগের ঝুঁকি</h3>
          <p>{g.risk.text}</p>
          {wide ? null : <StillMap view={view} className={styles.plate} />}
          <p className="small" aria-live="polite">
            {now?.upazila_ids.length
              ? `${now.name}: রঙিন উপজেলাগুলোয় ঝুঁকি বেশি।`
              : `${now?.name ?? ''}: উপজেলা ধরে তথ্য আসছে।`}
          </p>
          <ul className={styles.hazards}>
            {g.risk.hazards.map((h, i) => (
              <li key={h.name}>
                <button type="button" aria-pressed={i === hazard} onClick={() => onHazard(i)}>
                  <span>
                    {h.name}
                    {h.note ? <small>{h.note}</small> : null}
                  </span>
                  {h.level ? (
                    <span className={styles.level}>
                      <small>{LEVEL[h.level - 1]}</small>
                      <span aria-hidden="true">
                        {[1, 2, 3, 4].map((n) => (
                          <i
                            key={n}
                            className={cx(n <= h.level! && styles.full)}
                            style={{ height: 5 + n * 5 }}
                          />
                        ))}
                      </span>
                    </span>
                  ) : (
                    <small>যাচাই বাকি</small>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {g?.institutions.length ? (
        <section className={photos.length ? 'bare' : undefined}>
          <h3>গুরুত্বপূর্ণ প্রতিষ্ঠান</h3>
          <ul className={styles.rail}>
            {photos.map((x) => (
              <li key={x.name}>
                <Picture src={x.photo!.src} ratio={66} />
                <b>{x.name}</b>
                <small>{x.kind}</small>
                {x.text ? <p>{x.text}</p> : null}
              </li>
            ))}
          </ul>
          <Credits
            rows={photos.map((x) => ({
              name: x.name,
              credit: x.photo!.credit,
              sample: x.photo!.sample,
            }))}
          />
          <ul className={styles.plain}>
            {g.institutions
              .filter((x) => !x.photo)
              .map((x) => (
                <li key={x.name}>
                  <b>{x.name}</b>
                  <small>{x.kind}</small>
                  {x.text}
                </li>
              ))}
          </ul>
        </section>
      ) : null}

      {g?.initiatives?.length ? (
        <section>
          <h3>সরকারি উদ্যোগ</h3>
          <div>
            {g.initiatives.map((x) => (
              <Fold key={x.name} title={x.name}>
                {x.text ?? 'তথ্য আসছে'}
              </Fold>
            ))}
          </div>
        </section>
      ) : null}

      {g?.ngos.length ? (
        <section>
          <h3>অন্যান্য এনজিও</h3>
          <p>
            {g.ngos.join(', ')}
            {g.ngo_note ? ` (${g.ngo_note})` : ''}
          </p>
        </section>
      ) : null}
      <Soon
        d={d}
        missing={[
          !g?.risk && 'risk',
          !g?.institutions.length && 'institutions',
          !g?.initiatives?.length && 'initiatives',
          !g?.ngos.length && 'ngos',
        ]}
      />
    </>
  );
}

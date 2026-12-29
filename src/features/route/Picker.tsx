// Choosing one end of the trip: type a name, take a suggestion, or use my own position.
import { useMemo, useState } from 'react';
import {
  matchDistricts,
  nearestDistricts,
  useAtlasIndex,
  useMyDistrict,
  useOfficeSearch,
} from '../../api/index.ts';
import { toMapUnits } from '../../lib/travel/index.ts';
import { useAtlas } from '../../ui/atlas/AtlasProvider.tsx';
import { Icon } from '../../ui/kit/Icon.tsx';
import { nothingFound, officeGroup } from '../../ui/kit/office-group.tsx';
import { PlaceSearch, type PlaceGroup } from '../../ui/kit/PlaceSearch.tsx';
import styles from './Route.module.css';

export function Picker({
  side,
  current,
  onPick,
}: {
  side: 'from' | 'to';
  /** The other end, left out of the suggestions. */
  current: string | undefined;
  onPick: (key: string) => void;
}) {
  const all = useAtlasIndex();
  const mine = useMyDistrict();
  const { engine } = useAtlas();
  const [text, setText] = useState('');
  const [where, setWhere] = useState<'' | 'asking' | 'refused'>('');
  const offices = useOfficeSearch(text);

  const groups = useMemo<PlaceGroup[]>(() => {
    if (!all) return [];
    const row = (d: (typeof all.atlas.districts)[number]) => ({
      key: d.slug,
      name: d.name,
      mark: d.mark,
      note: `${all.division.get(d.division_id)} বিভাগ`,
    });
    if (text.trim()) {
      const found = matchDistricts(all.atlas.districts, text);
      return [
        { title: 'জেলা', rows: found.slice(0, 8).map(row) },
        {
          title: 'কাছাকাছি নামের জেলা',
          near: true,
          rows:
            found.length || offices.state === 'searching' || (offices.total && !offices.near)
              ? []
              : nearestDistricts(all.atlas.districts, text).map(row),
        },
        officeGroup(offices, (o) => ({
          key: `o-${o.id}`,
          name: o.name,
          note: [o.area, all.byId.get(o.district_id)?.name].filter(Boolean).join(', '),
        })),
      ];
    }
    const near = mine ? [mine, ...mine.neighbours.map((id) => all.byId.get(id)!)] : [];
    const cities = all.atlas.divisions.map((v) =>
      v.district_ids.map((id) => all.byId.get(id)!).find((d) => d.name === v.name),
    );
    return [
      { title: 'আপনার কাছের জেলা', rows: near.filter((d) => d.slug !== current).map(row) },
      {
        title: 'বিভাগীয় শহর',
        rows: cities.flatMap((d) => (d && d.slug !== current ? [row(d)] : [])),
      },
    ];
  }, [all, mine, text, offices, current]);

  const locate = () => {
    if (!navigator.geolocation) return setWhere('refused');
    setWhere('asking');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const [x, y] = toMapUnits(coords.latitude, coords.longitude);
        const ctx = document.createElement('canvas').getContext('2d');
        const at = ctx && engine?.model.districtAt(ctx, x, y, 12);
        const d = at && all?.byId.get(at.id);
        if (d) onPick(d.slug);
        else setWhere('refused');
      },
      () => setWhere('refused'),
      { timeout: 10_000, maximumAge: 300_000 },
    );
  };

  return (
    <div className={styles.picker}>
      <h1>{side === 'from' ? 'কোথা থেকে?' : 'কোথায় যাবেন?'}</h1>
      <PlaceSearch
        focus
        label="জেলা, কেন্দ্র বা কোড"
        value={text}
        onChange={setText}
        groups={groups}
        onPick={(r) => onPick(r.key)}
        onEnter={offices.ask}
        empty={all ? nothingFound(text) : null}
      >
        {text ? null : (
          <button type="button" className={styles.locate} onClick={locate}>
            <Icon name="locate" size={22} />
            <span>
              আমার অবস্থান
              {where ? (
                <small>
                  {where === 'asking'
                    ? 'অবস্থান খোঁজা হচ্ছে'
                    : 'অবস্থান পাওয়া যায়নি। নিচ থেকে জেলা বেছে নিন।'}
                </small>
              ) : null}
            </span>
          </button>
        )}
      </PlaceSearch>
    </div>
  );
}

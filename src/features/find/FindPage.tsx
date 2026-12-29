// Search: districts in Bangla or English, centres by the words of their name, place or kind. The text
// survives Back.
// Before anything is typed: what was opened last, the districts nearby, and one service at a time.
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  matchDistricts,
  nearestDistricts,
  useAtlasIndex,
  useMyDistrict,
  useOfficeSearch,
  type AtlasDistrict,
} from '../../api/index.ts';
import { count } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { readRecent } from '../../lib/recent.ts';
import { useReturning } from '../../lib/shell/index.ts';
import { useStage } from '../../ui/atlas/AtlasProvider.tsx';
import { nothingFound, officeGroup } from '../../ui/kit/office-group.tsx';
import { PlaceSearch, type PlaceGroup, type PlaceRow } from '../../ui/kit/PlaceSearch.tsx';

/** "সাভার, ঢাকা", or the district alone when the area only repeats it. */
const whereIs = (area: string | null, district = '') =>
  area && !area.startsWith(district) ? `${area}, ${district}` : district;

const service = (t: { id: string; count: number }, name: string): PlaceRow => ({
  key: t.id,
  name,
  icon: 'map',
  note: count(t.count),
  arrow: true,
  to: href.map(t.id),
});

const scene = { labels: 'none', glow: 1 } as const;

export function FindPage() {
  const all = useAtlasIndex();
  const mine = useMyDistrict();
  const navigate = useNavigate();
  const state = useLocation().state as { q?: string; focus?: boolean } | null;
  const kept = state?.q ?? '';
  const returning = useReturning();
  const [text, setText] = useState(kept);
  // The history entry learns the text a moment later, so that Back finds it and fast typing isn't lost.
  useEffect(() => {
    if (text === kept) return;
    const timer = window.setTimeout(
      () => void navigate('.', { replace: true, preventScrollReset: true, state: { q: text } }),
      250,
    );
    return () => window.clearTimeout(timer);
  }, [text, kept, navigate]);
  const offices = useOfficeSearch(text);
  useStage({ size: 'off', scene });

  const groups = useMemo<PlaceGroup[]>(() => {
    if (!all) return [];
    const row = (d: AtlasDistrict) => ({
      key: d.id,
      name: d.name,
      mark: d.mark,
      note: `${all.division.get(d.division_id)} বিভাগ`,
      to: href.district(d.slug),
    });
    if (text.trim()) {
      const found = matchDistricts(all.atlas.districts, text);
      return [
        { title: 'জেলা', rows: found.slice(0, 12).map(row) },
        {
          title: 'কাছাকাছি নামের জেলা',
          near: true,
          rows:
            found.length || offices.state === 'searching' || (offices.total && !offices.near)
              ? []
              : nearestDistricts(all.atlas.districts, text).map(row),
        },
        {
          title: 'মানচিত্রে দেখুন',
          rows: all.atlas.point_types
            .filter((t) => text.trim().length > 1 && t.name.includes(text.trim()))
            .map((t) => service(t, `সারা দেশের ${t.name}`)),
        },
        officeGroup(offices, (o) => ({
          key: o.id,
          name: o.name,
          note: whereIs(o.area, all.byId.get(o.district_id)?.name),
          to: href.office(o.id),
        })),
      ];
    }
    const recent = readRecent();
    const near = (mine ? [mine, ...mine.neighbours.map((id) => all.byId.get(id)!)] : []).filter(
      (d) => !recent.some((r) => r.to === href.district(d.slug)),
    );
    return [
      { title: 'সম্প্রতি খুলেছেন', rows: recent.map((r) => ({ key: r.to, ...r })) },
      { title: 'আপনার কাছের জেলা', rows: near.map(row) },
      {
        title: 'মানচিত্রে দেখুন',
        rows: all.atlas.point_types
          .filter((t) => t.id !== 'other')
          .sort((a, b) => b.count - a.count)
          .slice(0, 8)
          .map((t) => service(t, t.name)),
      },
    ];
  }, [all, mine, text, offices]);

  return (
    // Leaving by a result before the pause is over: write the text into this entry at once.
    <div
      onClickCapture={() => {
        if (text !== kept)
          window.history.replaceState(
            { ...(window.history.state as object), usr: { q: text } },
            '',
          );
      }}
    >
      <h1 className="vh">খুঁজুন</h1>
      <PlaceSearch
        // The field on home looks like this one, so there the cursor is expected. From the bar the
        // page opens without a keyboard over it.
        focus={!!state?.focus && !returning}
        label="জেলা, কেন্দ্র বা কোড"
        value={text}
        onChange={setText}
        groups={groups}
        onEnter={offices.ask}
        empty={all ? nothingFound(text) : null}
      />
    </div>
  );
}

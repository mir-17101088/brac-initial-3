// The offices beside the line in travel order, by district, and the one that was chosen.
import { useQueries, useQuery } from '@tanstack/react-query';
import { atlasQueries, useApiClient, useAtlasIndex } from '../../api/index.ts';
import { bn } from '../../lib/format/index.ts';
import { href } from '../../lib/paths/index.ts';
import { Button } from '../../ui/kit/Button.tsx';
import { CentreCard } from '../../ui/kit/CentreCard.tsx';
import { CentreRow } from '../../ui/kit/CentreRow.tsx';
import { Chips } from '../../ui/kit/Choice.tsx';
import type { Passed } from './use-journey.ts';
import styles from './Route.module.css';

const STEP = 20;
const km = (v: number) => (v < 1 ? '১ কিমির কম' : `~${bn(v)} কিমি`);

export function Chosen({
  office,
  from,
  onClose,
}: {
  office: Passed;
  from: string | undefined;
  onClose: () => void;
}) {
  const all = useAtlasIndex();
  const { data: o } = useQuery(atlasQueries.point(useApiClient(), office.id));
  const kind = all?.atlas.point_types.find((t) => t.id === office.type)?.name ?? '';
  const place = [o?.area, all?.byId.get(office.district)?.name].filter(Boolean).join(', ');
  return (
    <CentreCard
      id={office.id}
      name={o?.name}
      about={`${kind}, ${place}`}
      note={`শুরু থেকে ${km(office.km)}, পথ থেকে ${km(office.off)} দূরে`}
      way={href.route(from, `o-${office.id}`)}
      maps={
        o?.lat && o.lon
          ? `https://www.google.com/maps/search/?api=1&query=${o.lat}%2C${o.lon}`
          : undefined
      }
      onClose={onClose}
    />
  );
}

/** Where dots lie on top of each other, the others are offered by name. */
export function Beside({
  offices,
  onPick,
}: {
  offices: readonly Passed[];
  onPick: (id: string) => void;
}) {
  const api = useApiClient();
  const all = useAtlasIndex();
  const found = useQueries({ queries: offices.map((o) => atlasQueries.point(api, o.id)) });
  if (!offices.length) return null;
  return (
    <div className={styles.group}>
      <h3>একই জায়গায় আরও {bn(offices.length)} কেন্দ্র</h3>
      {offices.map((o, i) => (
        <CentreRow
          key={o.id}
          name={found[i]?.data?.name}
          about={all?.atlas.point_types.find((t) => t.id === o.type)?.name ?? ''}
          onPick={() => onPick(o.id)}
        />
      ))}
    </div>
  );
}

export function Offices({
  offices,
  type,
  shown,
  picked,
  onType,
  onMore,
  onPick,
}: {
  offices: readonly Passed[];
  type: string | undefined;
  shown: number;
  picked: string | undefined;
  onType: (type: string | undefined) => void;
  onMore: (shown: number) => void;
  onPick: (id: string) => void;
}) {
  const all = useAtlasIndex();
  const api = useApiClient();
  const fit = offices.filter((o) => !type || o.type === type);
  const groups: { id: string; list: Passed[] }[] = [];
  for (const o of fit.slice(0, shown)) {
    const g = groups[groups.length - 1];
    if (g?.id === o.district) g.list.push(o);
    else groups.push({ id: o.district, list: [o] });
  }
  // Names come by district, only for the part of the list that is open.
  const ids = Array.from(new Set(groups.map((g) => g.id)));
  const files = useQueries({ queries: ids.map((id) => atlasQueries.districtPoints(api, id)) });
  const names = new Map(files.flatMap((f) => (f.data?.items ?? []).map((p) => [p.id, p] as const)));
  if (!all) return null;
  const count = (id: string) => offices.filter((o) => o.type === id).length;
  const kinds = all.atlas.point_types.filter((t) => count(t.id));
  const kind = new Map<string, string>(kinds.map((t) => [t.id, t.name]));
  return (
    <>
      {kinds.length > 1 ? (
        <Chips
          rail
          label="কেন্দ্রের ধরন"
          value={type ?? ''}
          onChange={(t) => onType(t || undefined)}
          options={[
            { id: '', label: 'সব' },
            ...kinds.map((t) => ({ id: t.id, label: `${t.name} ${bn(count(t.id))}` })),
          ]}
        />
      ) : null}
      {groups.map((g, i) => (
        <div key={`${g.id} ${i}`} className={styles.group}>
          <h4>{all.byId.get(g.id)?.name}</h4>
          {g.list.map((o) => (
            <CentreRow
              key={o.id}
              name={names.get(o.id)?.name}
              about={[kind.get(o.type), names.get(o.id)?.area].filter(Boolean).join(', ')}
              far={km(o.km)}
              on={o.id === picked}
              onPick={() => onPick(o.id)}
            />
          ))}
        </div>
      ))}
      {fit.length > shown ? (
        <Button kind="plain" wide onClick={() => onMore(shown + STEP)}>
          আরও {bn(Math.min(STEP, fit.length - shown))} কেন্দ্র দেখুন
        </Button>
      ) : null}
    </>
  );
}

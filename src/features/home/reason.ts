// Why go there? One true sentence about a district I haven't visited, the most telling one first.
import type { Atlas, AtlasDistrict } from '../../api/index.ts';
import { bn } from '../../lib/format/index.ts';

const LAND: Record<string, string> = {
  haor: 'হাওরের জেলা।',
  coast: 'উপকূলের জেলা।',
  hills: 'পাহাড়ের জেলা।',
};
const RARE: readonly [type: string, text: string][] = [
  ['aarong', 'এখানে আড়ং আছে।'],
  ['blc', 'এখানে ব্র্যাক লার্নিং সেন্টার আছে।'],
  ['aaf', 'এখানে আয়েশা আবেদ ফাউন্ডেশনের কেন্দ্র আছে।'],
];

export function reasonFor(d: AtlasDistrict, atlas: Atlas, seen: ReadonlySet<string>): string {
  const land = atlas.landscapes.find((l) => l.district_ids.includes(d.id) && LAND[l.id]);
  if (land) return LAND[land.id]!;
  const next = d.neighbours.find((id) => seen.has(id));
  const name = next && atlas.districts.find((x) => x.id === next)?.name;
  if (name) return `${name} জেলার পাশেই, অথচ এখনো যাননি।`;
  const rare = RARE.find(([type]) => (d.points_by_type[type] ?? 0) > 0);
  if (rare) return rare[1];
  return `এখানে ব্র্যাকের ${bn(d.point_total)}টি কেন্দ্র আছে।`;
}

/** The next district to suggest: unseen, not one of the last few, in a random order. */
export function pickNext<T extends { id: string }>(
  unseen: readonly T[],
  recent: readonly string[],
  random: () => number = Math.random,
): T | undefined {
  const fresh = unseen.filter((d) => !recent.includes(d.id));
  const from = fresh.length ? fresh : unseen;
  return from[Math.floor(random() * from.length)];
}

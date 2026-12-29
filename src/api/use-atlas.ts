// The atlas in the shapes the pages use: districts by id and by slug, and my own district (names of
// districts: district-names.ts; centres: use-office-search.ts). Every page shares the cached answers
// of atlas-queries.ts.
import { useQuery } from '@tanstack/react-query';
import { atlasQueries } from './atlas-queries.ts';
import { useApiClient } from './context.tsx';
import { meQuery } from './shared-queries.ts';
import type { Schema } from './types.ts';

export type Atlas = Schema<'Atlas'>;
export type AtlasDistrict = Schema<'AtlasDistrict'>;
export interface AtlasIndex {
  atlas: Atlas;
  byId: ReadonlyMap<string, AtlasDistrict>;
  bySlug: ReadonlyMap<string, AtlasDistrict>;
  /** Division id to name. */
  division: ReadonlyMap<string, string>;
}

const index = (atlas: Atlas): AtlasIndex => ({
  atlas,
  byId: new Map(atlas.districts.map((d) => [d.id, d])),
  bySlug: new Map(atlas.districts.map((d) => [d.slug, d])),
  division: new Map(atlas.divisions.map((v) => [v.id, v.name])),
});

/** Undefined until the atlas has loaded. */
export function useAtlasIndex(): AtlasIndex | undefined {
  return useQuery({ ...atlasQueries.atlas(useApiClient()), select: index }).data;
}

/** For a page that can't start without the atlas: did it fail, and how to ask again (ui/kit/Coming). */
export function useAtlasLost(): { failed: boolean; again: () => void } {
  const { isError, refetch } = useQuery(atlasQueries.atlas(useApiClient()));
  return { failed: isError, again: () => void refetch() };
}

/** The district the signed-in colleague is posted to. */
export function useMyDistrict(): AtlasDistrict | undefined {
  const me = useQuery(meQuery(useApiClient())).data;
  const all = useAtlasIndex();
  return all?.byId.get(me?.user.posting_district_id ?? '');
}

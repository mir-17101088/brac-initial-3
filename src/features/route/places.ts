// A place in the URL is a district slug (its main town) or `o-<id>` for an office.
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  atlasQueries,
  isApiError,
  useApiClient,
  useAtlasIndex,
  type AtlasDistrict,
} from '../../api/index.ts';
import type { Network, Place } from '../../lib/travel/index.ts';

export interface End {
  /** As in the URL. */
  key: string;
  name: string;
  district: AtlasDistrict;
  place: Place;
  /** Exact position for a maps app; a district's town otherwise. */
  office?: string;
  /** The office's own position is a guess, so the trip ends at the district town. */
  town?: boolean;
}

const officeOf = (key: string | undefined) => (key?.startsWith('o-') ? key.slice(2) : '');
const isUnknown = (error: unknown) => isApiError(error) && error.code === 'not_found';

/** The office at one end can't be looked up: no line. That is not the same as "no such office". */
export function useLostEnd(key: string | undefined): { failed: boolean; again: () => void } {
  const id = officeOf(key);
  const { error, refetch } = useQuery({
    ...atlasQueries.point(useApiClient(), id),
    enabled: !!id,
  });
  return { failed: !!error && !isUnknown(error), again: () => void refetch() };
}

/** Undefined while loading or lost (useLostEnd), null when the URL names nothing we know. */
export function useEnd(key: string | undefined, net: Network | undefined): End | null | undefined {
  const all = useAtlasIndex();
  const id = officeOf(key);
  const { data: office, error } = useQuery({
    ...atlasQueries.point(useApiClient(), id),
    enabled: !!id,
  });
  const unknown = isUnknown(error);
  return useMemo(() => {
    if (!key || !all || !net) return undefined;
    const district = id ? all.byId.get(office?.district_id ?? '') : all.bySlug.get(key);
    if (!district) return id && !unknown ? undefined : null;
    const [x, y] = net.towns[district.id] ?? (district.label as [number, number]);
    const centre: Place = { x, y, town: district.id };
    if (!office || !id) return { key, name: district.name, district, place: centre };
    return office.position === 'exact'
      ? { key, name: office.name, district, office: id, place: { x: office.x, y: office.y } }
      : { key, name: office.name, district, office: id, place: centre, town: true };
  }, [key, id, all, net, office, unknown]);
}

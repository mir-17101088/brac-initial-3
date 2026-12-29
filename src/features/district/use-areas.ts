import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { adminAreasQuery, atlasQueries, useApiClient } from '../../api/index.ts';
import { useAtlas } from '../../ui/atlas/AtlasProvider.tsx';
import type { Box } from '../../ui/atlas/geometry.ts';
import { useDistrictOnMap } from '../../ui/atlas/use-district.ts';
import { readAreas } from './areas.ts';

/** Every upazila and city area, by id and by district; `data` is undefined until it has loaded. */
export const useAreas = () => useQuery({ ...adminAreasQuery(useApiClient()), select: readAreas });

/** Puts the upazilas of a district on the map; returns their outlines once they are there. */
export function useOutlines(district: string, enabled = true) {
  const { engine } = useAtlas();
  const list = useAreas().data?.of.get(district);
  const names = useMemo(() => list && new Map(list.map((a) => [a.id, a.name])), [list]);
  const shape = useQuery({ ...atlasQueries.shape(useApiClient(), district), enabled });
  useDistrictOnMap(district, shape.data, names, undefined);
  return engine?.model.details.get(district)?.upazilas;
}

/** An upazila with a good part of its surroundings, for the camera. */
export const roomy = ([x0, y0, x1, y1]: Box): Box => {
  const r = Math.max(x1 - x0, y1 - y0) * 0.4 + 2;
  return [x0 - r, y0 - r, x1 + r, y1 + r];
};

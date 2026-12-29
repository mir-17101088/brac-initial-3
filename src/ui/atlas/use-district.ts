// Gets one district ready for the stage: finer outline, upazilas and its photo.
import { useEffect, useState } from 'react';
import { useAtlas } from './AtlasProvider.tsx';
import { readDetail, type DistrictFile } from './detail.ts';

export function useDistrictOnMap(
  id: string,
  file: DistrictFile | undefined,
  names: ReadonlyMap<string, string | null> | undefined,
  photo: string | undefined,
): void {
  const { engine, stage } = useAtlas();
  useEffect(() => {
    if (!engine || !file || !names) return;
    stage.addDetail(
      id,
      readDetail(file, (u) => names.get(u) ?? null),
    );
  }, [engine, stage, id, file, names]);
  usePhotoOnMap(id, photo);
}

/** Loads a district's photo for the stage; true once it can show. */
export function usePhotoOnMap(id: string | undefined, photo: string | undefined): boolean {
  const { engine } = useAtlas();
  const [ready, setReady] = useState<string>();
  useEffect(() => {
    if (!engine || !id || !photo) return;
    engine.setPhoto(
      id,
      `${photo}${window.innerWidth * window.devicePixelRatio > 1100 ? '' : '-600'}.webp`,
      () => setReady(id),
    );
  }, [engine, id, photo]);
  return !!id && ready === id;
}

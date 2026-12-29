// The kept photos of one place, ready for <img>, with adding and deleting.
import { useCallback, useEffect, useRef, useState } from 'react';
import { onMine } from './mine.ts';
import { dropPhotos, keepPhoto, photosOf, type KeptPhoto, type PhotoPlace } from './photos.ts';

export interface ShownPhoto extends KeptPhoto {
  /** For <img src>, as long as the page is open. */
  url: string;
}
export interface Photos {
  /** Undefined while they are being read. */
  photos: readonly ShownPhoto[] | undefined;
  /** Photos being made smaller right now. */
  busy: boolean;
  /** Names of files that could not be read. */
  failed: readonly string[];
  add: (files: readonly File[]) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

export function usePhotos(place: PhotoPlace): Photos {
  const [state, setState] = useState<{ place: string; photos: readonly ShownPhoto[] }>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<readonly string[]>([]);
  /** A photo keeps its address while others come and go, so it never flashes. */
  const urls = useRef(new Map<string, string>());

  useEffect(() => {
    const known = urls.current;
    let live = true;
    let turn = 0;
    const read = () => {
      const mine = ++turn;
      void photosOf(place).then((found) => {
        if (!live || mine !== turn) return;
        const ids = new Set(found.map((p) => p.id));
        known.forEach((url, id) => {
          if (ids.has(id)) return;
          URL.revokeObjectURL(url);
          known.delete(id);
        });
        setState({
          place,
          photos: found.map((p) => {
            const url = known.get(p.id) ?? URL.createObjectURL(p.blob);
            known.set(p.id, url);
            return { ...p, url };
          }),
        });
      });
    };
    read();
    const off = onMine(read);
    return () => {
      live = false;
      off();
      known.forEach((url) => URL.revokeObjectURL(url));
      known.clear();
    };
  }, [place]);

  const add = useCallback(
    async (files: readonly File[]) => {
      setBusy(true);
      const bad: string[] = [];
      // One after the other: two large photos at once are too much for an old phone.
      for (const file of files) {
        try {
          await keepPhoto(place, file);
        } catch {
          bad.push(file.name);
        }
      }
      setFailed(bad);
      setBusy(false);
    },
    [place],
  );
  const remove = useCallback((id: string) => dropPhotos(place, [id]), [place]);
  return { photos: state?.place === place ? state.photos : undefined, busy, failed, add, remove };
}

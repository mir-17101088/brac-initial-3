import { pagePhoto } from '../../lib/page-photos.ts';
import { Credits } from './Credits.tsx';
import { Picture } from './Picture.tsx';
import styles from './PhotoPlace.module.css';

/**
 * Where a photo of BRAC's work belongs. Without one there is nothing at all, no empty frame. The
 * words beside it say what it shows, so it needs no text of its own.
 */
export function PhotoPlace({ id }: { id: string }) {
  const photo = pagePhoto(id);
  if (!photo) return null;
  return (
    <figure className={styles.place}>
      <Picture src={photo.src} ratio={(photo.height / photo.width) * 100} />
      <Credits rows={[{ name: '', credit: photo.credit, sample: photo.sample }]} />
    </figure>
  );
}

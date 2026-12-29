// Photos that belong to a place on a page (home and the pages about BRAC), by the id of the place.
// content/page-photos.json is empty until BRAC sends some; docs/PLACEHOLDERS.md lists the places.
import raw from '../../content/page-photos.json';

/** The same shape as Photo in the contract: `{src}-600.webp` and `{src}.webp`. */
export interface PagePhoto {
  src: string;
  width: number;
  height: number;
  credit: string;
  /** A borrowed picture that BRAC's own will replace. */
  sample: boolean;
}

const PHOTOS: Readonly<Record<string, PagePhoto | undefined>> = raw;
export const pagePhoto = (id: string): PagePhoto | undefined => PHOTOS[id];

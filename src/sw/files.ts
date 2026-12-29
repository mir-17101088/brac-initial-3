// Small rules about files and answers, apart from the worker so that they can be tested.
import { CONTENT, PHOTOS } from '../lib/offline/stores.ts';

/** `/assets/MapPage-7f0-ts3w.js` is `/assets/MapPage.js` in every build. */
export const stem = (path: string): string => path.replace(/-[\w-]{8}(\.\w+)$/, '$1');

/** Sample answers in a demo build (vite.config.ts names them): kept when seen, never fetched ahead. */
export const isSample = (path: string): boolean => path.includes('/assets/sample/');

/** FNV-1a: tells builds apart by the list of their files. */
export function fingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}

type Answer = Pick<Response, 'status' | 'type' | 'redirected' | 'headers'>;
const kind = (res: Answer) => res.headers.get('Content-Type') ?? '';

/** A good answer to exactly what was asked, and one we may look into: no error, no sign-in page. */
const good = (res: Answer): boolean =>
  res.status === 200 && (res.type === 'basic' || res.type === 'cors') && !res.redirected;

/** A script or style that really is one. A server that lost it may send index.html instead. */
export const isFile = (res: Answer, path: string): boolean =>
  good(res) &&
  (path.endsWith('.js')
    ? kind(res).includes('javascript')
    : !path.endsWith('.css') || kind(res).includes('css'));

/** May this answer be stored? */
export const isStorable = (res: Answer, store: string): boolean =>
  good(res) &&
  !/no-store/i.test(res.headers.get('Cache-Control') ?? '') &&
  ((store === CONTENT && kind(res).includes('json')) ||
    (store === PHOTOS && kind(res).startsWith('image/')));

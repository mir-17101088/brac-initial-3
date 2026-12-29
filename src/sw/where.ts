// Which addresses the worker answers, and how. Whatever isn't named here goes past it untouched:
// everything about one person (/me, /account, /auth), games, uploads, searches, every write.

export type Kind =
  /** A page of the app being opened: index.html, whatever the address. */
  | 'page'
  /** A file of this build. */
  | 'file'
  /** Something to read that is the same for everybody. */
  | 'content'
  | 'photo';

export interface Asked {
  method: string;
  url: URL;
  /** The browser opens a page, as against a page asking for something. */
  navigate: boolean;
}
export interface Here {
  /** Where the app lives, with a slash at the end. */
  home: URL;
  /** Where the API answers, without one (VITE_API_BASE_URL). */
  api: URL;
  /** This build's files, by path. */
  files: { has(path: string): boolean };
}

/**
 * The answers of the API that may be stored. A list of what is allowed, not of what is forbidden:
 * a new endpoint stays out until somebody has thought about it.
 */
const SHARED: readonly RegExp[] = [
  /^atlas$/,
  /^admin-areas$/,
  /^service-points\/map$/,
  // One centre. The search has the same shape, and its address holds what a person typed.
  /^service-points\/(?!search$)[^/]+$/,
  /^districts\/[^/]+\/(?:guide|service-points)$/,
  /^geo\/districts\/[^/]+$/,
];

export function kindOf({ method, url, navigate }: Asked, { home, api, files }: Here): Kind | null {
  if (method !== 'GET') return null;
  if (url.origin === api.origin && url.pathname.startsWith(`${api.pathname}/`)) {
    const path = url.pathname.slice(api.pathname.length + 1);
    return !navigate && !url.search && SHARED.some((r) => r.test(path)) ? 'content' : null;
  }
  if (url.origin !== home.origin || !url.pathname.startsWith(home.pathname)) return null;
  const path = url.pathname.slice(home.pathname.length);
  // /auth/* belongs to the server's sign-in, and an address with an ending is a file.
  if (navigate) return /^(?:api|auth)(?:\/|$)|\.\w+$/.test(path) ? null : 'page';
  if (files.has(url.pathname)) return 'file';
  if (url.search) return null;
  if (/^places\/[^/]+\.json$/.test(path)) return 'content';
  if (/^photos\/[^/]+\.(?:webp|avif|jpe?g|png)$/.test(path)) return 'photo';
  return null;
}

/** No page opens without these, so they are never dropped to make room for others. */
export const isBasic = (address: string): boolean =>
  /\/(?:atlas|admin-areas|service-points\/map)$/.test(address);

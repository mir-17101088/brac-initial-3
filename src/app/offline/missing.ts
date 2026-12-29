// The code of a page didn't come: there is no line, or a new version has taken the old files off
// the server while the app was open.
import { mayReload } from '../../lib/offline/rules.ts';
import { isOnline } from '../../lib/shell/index.ts';

export function isMissing(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : typeof e === 'string' ? e : '';
  return /dynamically imported module|Importing a module script failed|Unable to preload CSS|Failed to fetch|Loading chunk/i.test(
    msg,
  );
}

/**
 * With a line, the new version has the page: loads the app again, once per file and build, so never
 * in a loop. True when the page is about to go.
 */
export function reloadOnce(error: unknown, reload = () => window.location.reload()): boolean {
  if (!isMissing(error) || !isOnline()) return false;
  // The address of this script names the build.
  if (!mayReload(`${import.meta.url} ${String(error)}`)) return false;
  reload();
  return true;
}

/**
 * Around the `lazy` of a route. While the app loads again, the page that is open stays. Otherwise
 * `instead` takes the place of the page: the router itself shows nothing at all when a lazy page
 * fails (React Router 7.18 goes on waiting for it).
 */
export function careful<T>(
  load: () => Promise<T>,
  instead: (error: unknown) => T,
  reload?: () => void,
): () => Promise<T> {
  return () =>
    load().catch((error: unknown) =>
      reloadOnce(error, reload) ? new Promise<T>(() => undefined) : instead(error),
    );
}

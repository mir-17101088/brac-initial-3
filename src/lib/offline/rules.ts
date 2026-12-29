const HOUR = 3_600_000;

/**
 * Is it time to look for a new version? `last` is null when nobody has looked yet. A clock that was
 * set back counts as yes, otherwise a wrong date would stop the looking for good.
 */
export const isDue = (last: number | null, now: number): boolean =>
  last === null || now < last || now - last >= HOUR;

const KEY = 'bd.reloaded';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

function session(): Store | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
function done(store: Store | null): string[] {
  try {
    const list: unknown = JSON.parse(store?.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
}

/**
 * May the page load itself again because of this trouble? True once per tab, and the answer is
 * written down before the page goes. Where that can't be done it is no: a page that reloads for ever
 * is worse than a button.
 */
export function mayReload(trouble: string, store = session()): boolean {
  if (!store || done(store).includes(trouble)) return false;
  try {
    store.setItem(KEY, JSON.stringify([...done(store), trouble]));
  } catch {
    return false;
  }
  return done(store).includes(trouble);
}

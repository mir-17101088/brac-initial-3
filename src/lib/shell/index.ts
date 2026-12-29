// What a page tells the app frame, without importing src/app:
// - fixed, per route: `handle` (ShellHandle) in the feature's routes.ts;
// - changing, per page: usePageChrome({ title, up, bar });
// - the connection state: useOnline().
export type { ShellHandle, ShellTab } from './handle.ts';
export {
  getPageChrome,
  setTitleSeen,
  subscribePageChrome,
  usePageChrome,
  type PageChrome,
} from './chrome.ts';
export { depth, useReturning } from './history.ts';
export { useDock } from './use-dock.ts';
export { isOnline, useOnline } from './online.ts';

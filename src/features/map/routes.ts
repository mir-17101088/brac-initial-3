// The country map: by service, by landscape, or what is near a place.
import type { RouteObject } from 'react-router';
import { PATHS } from '../../lib/paths/index.ts';
import type { ShellHandle } from '../../lib/shell/index.ts';

export const routes: RouteObject[] = [
  {
    path: PATHS.map,
    lazy: async () => ({ Component: (await import('./MapPage.tsx')).MapPage }),
    handle: { tab: 'map', root: true, title: 'মানচিত্র' } satisfies ShellHandle,
  },
];

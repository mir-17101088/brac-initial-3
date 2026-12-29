// A journey between any two districts or offices, by road, rail or river.
import type { RouteObject } from 'react-router';
import { PATHS } from '../../lib/paths/index.ts';
import type { ShellHandle } from '../../lib/shell/index.ts';

export const routes: RouteObject[] = [
  {
    path: PATHS.route,
    lazy: async () => ({ Component: (await import('./RoutePage.tsx')).RoutePage }),
    handle: { tab: 'route', root: true, title: 'পথ' } satisfies ShellHandle,
  },
];

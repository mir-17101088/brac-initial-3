// Home: today's clue, my district, somewhere new to go.
import type { RouteObject } from 'react-router';
import { PATHS } from '../../lib/paths/index.ts';
import type { ShellHandle } from '../../lib/shell/index.ts';

export const routes: RouteObject[] = [
  {
    path: PATHS.home,
    lazy: async () => ({ Component: (await import('./HomePage.tsx')).HomePage }),
    handle: { tab: 'home', root: true } satisfies ShellHandle,
  },
];

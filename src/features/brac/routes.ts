// About BRAC: what it is, what it does, where.
import type { RouteObject } from 'react-router';
import { PATHS } from '../../lib/paths/index.ts';
import type { ShellHandle } from '../../lib/shell/index.ts';

export const routes: RouteObject[] = [
  {
    path: PATHS.brac,
    lazy: async () => ({ Component: (await import('./BracPage.tsx')).BracPage }),
    handle: { up: '/', title: 'ব্র্যাকের গল্প' } satisfies ShellHandle,
  },
];

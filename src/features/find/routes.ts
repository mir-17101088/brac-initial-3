// Search: districts by name, offices by name or code.
import type { RouteObject } from 'react-router';
import { PATHS } from '../../lib/paths/index.ts';
import type { ShellHandle } from '../../lib/shell/index.ts';

export const routes: RouteObject[] = [
  {
    path: PATHS.find,
    lazy: async () => ({ Component: (await import('./FindPage.tsx')).FindPage }),
    handle: { tab: 'find', root: true, title: 'খুঁজুন' } satisfies ShellHandle,
  },
];

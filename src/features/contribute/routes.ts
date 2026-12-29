// A correction or an addition from a colleague; it waits for review.
import type { RouteObject } from 'react-router';
import { PATHS } from '../../lib/paths/index.ts';
import type { ShellHandle } from '../../lib/shell/index.ts';

export const routes: RouteObject[] = [
  {
    path: PATHS.contribute,
    lazy: async () => ({ Component: (await import('./ContributePage.tsx')).ContributePage }),
    handle: { tab: 'me', up: '/me', title: 'তথ্য জানান' } satisfies ShellHandle,
  },
];

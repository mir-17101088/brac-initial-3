// My account: profile, settings, sign-out.
import type { RouteObject } from 'react-router';
import { PATHS } from '../../lib/paths/index.ts';
import type { ShellHandle } from '../../lib/shell/index.ts';

export const routes: RouteObject[] = [
  {
    path: PATHS.account,
    lazy: async () => ({ Component: (await import('./AccountPage.tsx')).AccountPage }),
    handle: { title: 'অ্যাকাউন্ট' } satisfies ShellHandle,
  },
];

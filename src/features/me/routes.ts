// My visits: a stamp for every district, by division, and one visit with its photos and note.
import type { RouteObject } from 'react-router';
import { PATHS } from '../../lib/paths/index.ts';
import type { ShellHandle } from '../../lib/shell/index.ts';

export const routes: RouteObject[] = [
  {
    path: PATHS.me,
    lazy: async () => ({ Component: (await import('./MePage.tsx')).MePage }),
    handle: { tab: 'me', title: 'আমার দেখা', keepTitle: true } satisfies ShellHandle,
  },
  {
    path: PATHS.visit,
    lazy: async () => ({ Component: (await import('./VisitPage.tsx')).VisitPage }),
    handle: { tab: 'me', up: '/me' } satisfies ShellHandle,
  },
];

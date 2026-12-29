// Stories and photos from colleagues, and sharing one.
import type { RouteObject } from 'react-router';
import { PATHS } from '../../lib/paths/index.ts';
import type { ShellHandle } from '../../lib/shell/index.ts';

const list = async () => ({ Component: (await import('./StoriesPage.tsx')).StoriesPage });

export const routes: RouteObject[] = [
  {
    path: PATHS.stories,
    lazy: list,
    handle: { tab: 'me', up: '/me', title: 'সহকর্মীদের গল্প' } satisfies ShellHandle,
  },
  // Until there are published stories, a link to one opens the list.
  {
    path: PATHS.story,
    lazy: list,
    handle: { tab: 'me', up: '/stories', title: 'সহকর্মীদের গল্প' } satisfies ShellHandle,
  },
  {
    path: PATHS.share,
    lazy: async () => ({ Component: (await import('./SharePage.tsx')).SharePage }),
    handle: { tab: 'me', up: '/stories', title: 'গল্প বা ছবি পাঠান' } satisfies ShellHandle,
  },
];

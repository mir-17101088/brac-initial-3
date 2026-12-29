// The games: the daily district (the one that scores), two short ones, and the weekly list.
import type { RouteObject } from 'react-router';
import { PATHS } from '../../lib/paths/index.ts';
import type { ShellHandle } from '../../lib/shell/index.ts';

export const routes: RouteObject[] = [
  {
    path: PATHS.play,
    lazy: async () => ({ Component: (await import('./HubPage.tsx')).HubPage }),
    handle: { tab: 'play', root: true, title: 'খেলা' } satisfies ShellHandle,
  },
  {
    path: PATHS.today,
    lazy: async () => ({ Component: (await import('./TodayPage.tsx')).TodayPage }),
    handle: { tab: 'play', up: '/play', title: 'আজকের জেলা' } satisfies ShellHandle,
  },
  {
    path: PATHS.quiz,
    lazy: async () => ({ Component: (await import('./QuizPage.tsx')).QuizPage }),
    handle: { tab: 'play', up: '/play', title: 'কুইজ' } satisfies ShellHandle,
  },
  {
    path: PATHS.dash,
    lazy: async () => ({ Component: (await import('./DashPage.tsx')).DashPage }),
    handle: { tab: 'play', up: '/play', title: '৬০ সেকেন্ডে কয়টা?' } satisfies ShellHandle,
  },
  {
    path: PATHS.far,
    lazy: async () => ({ Component: (await import('./FarPage.tsx')).FarPage }),
    handle: { tab: 'play', up: '/play', title: 'কত দূর?' } satisfies ShellHandle,
  },
  {
    path: PATHS.week,
    lazy: async () => ({ Component: (await import('./WeekPage.tsx')).WeekPage }),
    handle: { tab: 'play', up: '/play', title: 'এই সপ্তাহের তালিকা' } satisfies ShellHandle,
  },
];

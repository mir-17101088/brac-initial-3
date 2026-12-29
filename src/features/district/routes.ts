// One district, its offices, one of its upazilas, and one office.
import type { RouteObject } from 'react-router';
import { PATHS } from '../../lib/paths/index.ts';
import type { ShellHandle } from '../../lib/shell/index.ts';

export const routes: RouteObject[] = [
  {
    path: PATHS.offices,
    lazy: async () => ({ Component: (await import('./OfficesPage.tsx')).OfficesPage }),
    handle: { tab: 'map', up: '/map', title: 'কেন্দ্রের তালিকা' } satisfies ShellHandle,
  },
  {
    path: PATHS.upazila,
    lazy: async () => ({ Component: (await import('./UpazilaPage.tsx')).UpazilaPage }),
    handle: { tab: 'map', up: '/map' } satisfies ShellHandle,
  },
  {
    path: PATHS.district,
    lazy: async () => ({ Component: (await import('./DistrictPage.tsx')).DistrictPage }),
    handle: { tab: 'map', up: '/map' } satisfies ShellHandle,
  },
  {
    path: PATHS.office,
    lazy: async () => ({ Component: (await import('./OfficePage.tsx')).OfficePage }),
    handle: { tab: 'map', up: '/map' } satisfies ShellHandle,
  },
];

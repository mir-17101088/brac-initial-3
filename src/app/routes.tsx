// The route table. Every page is lazy; a feature owns its `routes.ts` (src/features/<name>/routes.ts)
// and the app mounts them inside the signed-in frame:
//
//   root (RootLayout: scroll, focus, title, toast)
//   |- /signin, /auth/callback          no session needed
//   '- session (SessionLayout: sign-in, then /me)
//      '- frame (AtlasShell: map, header, bar)
//         |- every feature's routes
//         '- *                          not found
import { Navigate, useLocation, type RouteObject } from 'react-router';
import { useAuthState, type ReturnState } from '../auth/index.ts';
import { routes as account } from '../features/account/routes.ts';
import { routes as brac } from '../features/brac/routes.ts';
import { routes as contribute } from '../features/contribute/routes.ts';
import { routes as district } from '../features/district/routes.ts';
import { routes as find } from '../features/find/routes.ts';
import { routes as home } from '../features/home/routes.ts';
import { routes as map } from '../features/map/routes.ts';
import { routes as me } from '../features/me/routes.ts';
import { routes as play } from '../features/play/routes.ts';
import { routes as route } from '../features/route/routes.ts';
import { routes as stories } from '../features/stories/routes.ts';
import { PATHS } from '../lib/paths/index.ts';
import type { ShellHandle } from '../lib/shell/index.ts';
import { AuthCallbackPage, ForgotPage, SignInPage, SignUpPage } from './pages/auth/index.ts';
import { careful } from './offline/missing.ts';
import { NotFoundPage, Problem, RouteError } from './pages/errors/ErrorPage.tsx';
import { AtlasShell } from './shell/AtlasShell.tsx';
import { BootSkeleton } from './shell/BootSkeleton.tsx';
import { RootLayout } from './shell/RootLayout.tsx';
import { SessionLayout } from './shell/SessionLayout.tsx';

/** A feature added later goes here once, and nowhere else in src/app. */
export const FEATURE_ROUTES: readonly RouteObject[] = [
  ...home,
  ...play,
  ...route,
  ...map,
  ...district,
  ...find,
  ...me,
  ...stories,
  ...contribute,
  ...brac,
  ...account,
];

/** Fetches every page's code ahead, so that moving about is instant and works when the line drops. */
function warm(): void {
  FEATURE_ROUTES.forEach((r) => {
    if (typeof r.lazy === 'function') void r.lazy().catch(() => undefined);
  });
}

/** /signin: signed in already goes home (or where the state says); otherwise the sign-in page. */
function SignInRoute() {
  const { status } = useAuthState();
  const location = useLocation();
  const returnTo = (location.state as { returnTo?: ReturnState } | null)?.returnTo;
  if (status === 'signed-in') return <Navigate to={returnTo?.path ?? PATHS.home} replace />;
  return returnTo ? <SignInPage returnTo={returnTo} /> : <SignInPage />;
}

const lost = (error: unknown) => ({ Component: () => <Problem error={error} /> });

/** Two ways to fail: the page's code doesn't come, or it comes and breaks. */
const withError = (r: RouteObject): RouteObject => ({
  ...r,
  ...(typeof r.lazy === 'function' ? { lazy: careful(r.lazy, lost) } : {}),
  errorElement: <RouteError />,
});

export function createRoutes(features: readonly RouteObject[] = FEATURE_ROUTES): RouteObject[] {
  return [
    {
      id: 'root',
      element: <RootLayout />,
      errorElement: <RouteError />,
      hydrateFallbackElement: <BootSkeleton />,
      children: [
        {
          path: PATHS.signin,
          element: <SignInRoute />,
          handle: { title: 'সাইন ইন' } satisfies ShellHandle,
        },
        {
          path: PATHS.signup,
          element: <SignUpPage />,
          handle: { title: 'নতুন অ্যাকাউন্ট' } satisfies ShellHandle,
        },
        {
          path: PATHS.forgot,
          element: <ForgotPage />,
          handle: { title: 'পাসওয়ার্ড ভুলে গেছি' } satisfies ShellHandle,
        },
        { path: PATHS.authCallback, element: <AuthCallbackPage /> },
        {
          id: 'session',
          element: <SessionLayout />,
          children: [
            {
              id: 'frame',
              element: <AtlasShell warm={warm} />,
              children: [
                ...features.map(withError),
                {
                  path: '*',
                  element: <NotFoundPage />,
                  handle: { title: 'পাতাটি পাওয়া যায়নি' } satisfies ShellHandle,
                },
              ],
            },
          ],
        },
      ],
    },
  ];
}

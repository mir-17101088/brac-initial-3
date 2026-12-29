// The app root (F9): services first (auth before the router, ARCHITECTURE §4), then the
// providers features rely on: auth, the ApiClient, TanStack Query, and the router.
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, type createBrowserRouter } from 'react-router';
import { ApiClientProvider } from '../api/context.tsx';
import { AuthRoot } from '../auth/index.ts';
import { ServicesProvider, type Services } from './services.tsx';

export type AppRouter = ReturnType<typeof createBrowserRouter>;

export function App({ services, router }: { services: Services; router: AppRouter }) {
  return (
    <AuthRoot auth={services.auth}>
      <ApiClientProvider client={services.api}>
        <QueryClientProvider client={services.queryClient}>
          <ServicesProvider value={services}>
            <RouterProvider router={router} />
          </ServicesProvider>
        </QueryClientProvider>
      </ApiClientProvider>
    </AuthRoot>
  );
}

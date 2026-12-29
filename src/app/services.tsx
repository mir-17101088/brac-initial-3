// The app's long-lived objects, made once before the router (ARCHITECTURE §4, §5): the auth
// session, the ApiClient, the QueryClient and the prefs sync, plus what a sign-out purges.
import { createContext, useContext, type ReactNode } from 'react';
import { createApiClient, type ApiClient } from '../api/client.ts';
import { ME_KEY, type MeData } from '../api/shared-queries.ts';
import {
  createAuth,
  guestAware,
  isMine,
  type AuthSession,
  type PurgeReason,
} from '../auth/index.ts';
import type { QueryClient } from '@tanstack/react-query';
import { createPrefsSync, type PrefsSync } from './prefs-sync.ts';
import { createQueryClient } from './query.ts';

export interface Services {
  auth: AuthSession;
  api: ApiClient;
  queryClient: QueryClient;
  prefsSync: PrefsSync;
}

export interface ServicesOptions {
  auth?: AuthSession;
  api?: ApiClient;
  queryClient?: QueryClient;
  /** More purge steps (storage, service worker caches); run after the query cache is gone. */
  purge?: ((reason: PurgeReason) => void | Promise<void>)[];
}

export function createServices(opts: ServicesOptions = {}): Services {
  const auth = opts.auth ?? createAuth();
  const queryClient = opts.queryClient ?? createQueryClient();
  const inner =
    opts.api ??
    createApiClient({
      baseUrl: import.meta.env.VITE_API_BASE_URL || '/api/v1',
      auth: auth.apiAuth,
    });
  auth.connect(inner);
  const api = guestAware(inner, auth, () => {
    void queryClient.invalidateQueries({ predicate: isMine });
  });
  const prefsSync = createPrefsSync({
    api,
    // PATCH /me/prefs answers with the full prefs: keep the cached /me in step.
    onSynced: (prefs) =>
      queryClient.setQueryData<MeData>(ME_KEY, (me) => (me ? { ...me, prefs } : me)),
  });
  // Sign-out or another user on this device (§4 step 6): nothing of the last user survives.
  auth.onPurge(async (reason) => {
    await queryClient.cancelQueries();
    queryClient.clear();
    prefsSync.reset();
    for (const step of opts.purge ?? []) {
      try {
        await step(reason);
      } catch {
        // One failed step must not keep the rest (or the sign-out) from running.
      }
    }
  });
  // A query that was mounted during the purge may have refetched with the old token: once
  // signed out, drop the cache again (a fetch still in flight lands in the removed query).
  auth.subscribe(() => {
    if (auth.getSnapshot().status !== 'signed-out') return;
    void queryClient.cancelQueries();
    queryClient.clear();
  });
  return { auth, api, queryClient, prefsSync };
}

const ServicesContext = createContext<Services | null>(null);

export function ServicesProvider({ value, children }: { value: Services; children: ReactNode }) {
  return <ServicesContext.Provider value={value}>{children}</ServicesContext.Provider>;
}

export function useServices(): Services {
  const s = useContext(ServicesContext);
  if (!s) throw new Error('useServices() outside <ServicesProvider>');
  return s;
}

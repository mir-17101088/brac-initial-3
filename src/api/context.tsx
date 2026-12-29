// The app's one ApiClient, for features (features can't import src/app, so the shell
// provides the client here). Feature code:
//
//   const api = useApiClient();
//   useQuery(atlasQueries.guide(api, id))
import { createContext, useContext, type ReactNode } from 'react';
import type { ApiClient } from './client.ts';

const ApiClientContext = createContext<ApiClient | null>(null);

export function ApiClientProvider({
  client,
  children,
}: {
  client: ApiClient;
  children: ReactNode;
}) {
  return <ApiClientContext.Provider value={client}>{children}</ApiClientContext.Provider>;
}

export function useApiClient(): ApiClient {
  const client = useContext(ApiClientContext);
  if (!client) throw new Error('useApiClient() outside <ApiClientProvider>');
  return client;
}

// The one QueryClient (ARCHITECTURE §5). The ApiClient already retries network errors, 429 and
// 5xx with backoff (§3), so Query never retries. networkMode offlineFirst (§1): a query still
// runs while offline, so the service worker's cache can answer it; the ApiClient's own retries
// pause offline. Features set their own staleTime per §5 (district 10 min, home 5 min, …).
import { onlineManager, QueryClient } from '@tanstack/react-query';

const MIN = 60_000;

export function createQueryClient(): QueryClient {
  // Query takes a line for granted until it sees it go. An app that was opened without one (src/sw)
  // would not notice when it comes back, and what had failed would stay away.
  onlineManager.setOnline(navigator.onLine !== false);
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        networkMode: 'offlineFirst',
        staleTime: 5 * MIN,
        gcTime: 30 * MIN,
        refetchOnWindowFocus: true,
      },
      mutations: {
        retry: false,
        networkMode: 'offlineFirst',
      },
    },
  });
}

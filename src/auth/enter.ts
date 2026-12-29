// After the server has set the session cookies: who is it (GET /me), then the app switches over in
// place. What was loaded for a guest is loaded again for the person.
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { ME_KEY, useApiClient } from '../api/index.ts';
import { useAuth } from './react.tsx';

/** Keys of what belongs to the person; everything else is the same for everyone. */
const MINE = new Set(['footprint', 'corrections', 'my-stories', 'game', 'account']);
export const isMine = (q: { queryKey: readonly unknown[] }) => MINE.has(String(q.queryKey[0]));

export function useEnter(): () => Promise<void> {
  const auth = useAuth();
  const api = useApiClient();
  const cache = useQueryClient();
  return useCallback(async () => {
    // `raw`, because the app's own client still answers for a guest here.
    const { data: me } = await api.raw.GET('/me');
    if (!me) throw new Error('No session after signing in');
    await auth.enter(me.user.id);
    cache.setQueryData(ME_KEY, me);
    void cache.invalidateQueries({ predicate: isMine });
  }, [api, auth, cache]);
}

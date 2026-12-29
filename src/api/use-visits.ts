// The districts I have been to. Marking shows at once and is undone if the server refuses.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { atlasQueries } from './atlas-queries.ts';
import { useApiClient } from './context.tsx';
import { meQuery } from './shared-queries.ts';
import type { Schema } from './types.ts';

type Footprint = Schema<'Footprint'>;

export interface Visits {
  /** Districts I have been to, my own included. Undefined while loading, or when it can't come. */
  seen: ReadonlySet<string> | undefined;
  /** It can't come: the list is private, so it isn't stored for a phone without a line. */
  lost: boolean;
  again: () => void;
  /** The district I am posted to: seen from the first day, so it can't be unmarked. */
  home: string | undefined;
  set: (district_id: string, visited: boolean) => void;
}

/** "I was here" as a request, for the sheet that keeps it while somebody signs in. */
export const visitRequest = (district_id: string) => ({
  method: 'put' as const,
  path: '/me/footprint/{district_id}',
  init: { params: { path: { district_id } }, body: { marked_at: new Date().toISOString() } },
});

export function useVisits(): Visits {
  const api = useApiClient();
  const client = useQueryClient();
  const query = atlasQueries.footprint(api);
  const { data, isError, refetch } = useQuery(query);
  const lost = isError && !data;
  const home = useQuery(meQuery(api)).data?.user.posting_district_id ?? undefined;
  const seen = useMemo(
    () => data && new Set([...data.visits.map((v) => v.district_id), ...(home ? [home] : [])]),
    [data, home],
  );
  const save = useMutation({
    mutationFn: async ({ id, visited, at }: { id: string; visited: boolean; at: string }) => {
      const path = { district_id: id };
      if (visited)
        await api.put('/me/footprint/{district_id}', { params: { path }, body: { marked_at: at } });
      else
        await api.delete('/me/footprint/{district_id}', {
          params: { path, query: { marked_at: at } },
        });
    },
    onMutate: async ({ id, visited, at }) => {
      await client.cancelQueries({ queryKey: query.queryKey });
      const before = client.getQueryData<Footprint>(query.queryKey);
      if (before) {
        const rest = before.visits.filter((v) => v.district_id !== id);
        const visits = visited
          ? [{ district_id: id, marked_at: at, source: 'self' as const }, ...rest]
          : rest;
        client.setQueryData<Footprint>(query.queryKey, { ...before, count: visits.length, visits });
      }
      return before;
    },
    onError: (_e, _v, before) => client.setQueryData(query.queryKey, before),
  });
  const { mutate } = save;
  return useMemo(
    () => ({
      seen,
      lost,
      again: () => void refetch(),
      home,
      set: (id, visited) => mutate({ id, visited, at: new Date().toISOString() }),
    }),
    [seen, lost, refetch, home, mutate],
  );
}

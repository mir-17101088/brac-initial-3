// Searching centres while somebody types, for every page that does it. One request per pause in
// typing, the older one is cancelled. The last answer stays until the next is there, marked as old,
// and "nothing found" is only said when the server has said so.
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useOnline } from '../lib/shell/index.ts';
import { atlasQueries } from './atlas-queries.ts';
import { useApiClient } from './context.tsx';
import type { Schema } from './types.ts';

/** Long enough that a word typed in one go is one question. */
const PAUSE = 300;
/** Shorter texts are not asked (api/paths/atlas.yaml). */
const LEAST = 2;

export interface OfficeSearch {
  state: 'idle' | 'searching' | 'found' | 'failed' | 'offline';
  items: readonly Schema<'ServicePoint'>[];
  /** How many fit in all; `items` are the first 20. */
  total: number;
  /** No centre has every word: these only come near. */
  near: boolean;
  /** The items are for an earlier text; the answer for this one is on its way. */
  old: boolean;
  /** Asks at once: after a failure, or when Enter comes before the pause is over. */
  ask: () => void;
}

export function useOfficeSearch(text: string): OfficeSearch {
  const q = text.trim().replace(/\s+/g, ' ').slice(0, 80);
  const [asked, setAsked] = useState(q);
  useEffect(() => {
    if (asked === q) return;
    const timer = window.setTimeout(() => setAsked(q), PAUSE);
    return () => window.clearTimeout(timer);
  }, [asked, q]);

  const online = useOnline();
  const { data, isError, isFetching, refetch } = useQuery({
    ...atlasQueries.search(useApiClient(), asked),
    enabled: asked.length >= LEAST,
  });
  const idle = q.length < LEAST;
  // The answer that was shown last. An empty field ends it at once: what is typed then is a new search.
  const [last, setLast] = useState<Schema<'ServicePointSearch'>>();
  if (idle) {
    if (last) setLast(undefined);
    if (asked !== q) setAsked(q);
  } else if (data && data !== last) setLast(data);

  const ask = useCallback(() => {
    if (asked !== q) setAsked(q);
    else if (isError) void refetch();
  }, [asked, q, isError, refetch]);

  const now = asked === q ? data : undefined;
  const failed = asked === q && isError && !isFetching;
  return useMemo(() => {
    const shown = idle || failed ? undefined : (now ?? last);
    return {
      state: idle ? 'idle' : now ? 'found' : !failed ? 'searching' : online ? 'failed' : 'offline',
      items: shown?.items ?? [],
      total: shown?.total ?? 0,
      near: shown?.near ?? false,
      old: !!shown && !now,
      ask,
    };
  }, [idle, failed, now, last, online, ask]);
}

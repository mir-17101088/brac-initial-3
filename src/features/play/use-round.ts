// The clue game as the server runs it: the page only sends guesses and shows what comes back.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { atlasQueries, useApiClient, type Schema } from '../../api/index.ts';

export type Round = Schema<'GameRound'>;

export function useRound() {
  const api = useApiClient();
  const client = useQueryClient();
  const daily = useQuery(atlasQueries.today(api));
  /** A practice round in progress; it never scores. */
  const [practice, setPractice] = useState<Round>();
  const keep = (r: Round) => {
    if (r.kind === 'practice') return setPractice(r);
    client.setQueryData<Round>(atlasQueries.today(api).queryKey, r);
    if (r.status !== 'open')
      void client.invalidateQueries({ queryKey: atlasQueries.board(api).queryKey });
  };
  const round = practice ?? daily.data;
  const send = useMutation({
    mutationFn: (district_id: string | null) => {
      if (!round) throw new Error('No round to guess in');
      return api.post('/game/rounds/{round_id}/guesses', {
        params: { path: { round_id: round.id } },
        body: { district_id },
      });
    },
    onSuccess: keep,
  });
  const start = useMutation({ mutationFn: () => api.post('/game/rounds'), onSuccess: keep });
  return {
    round,
    failed: daily.isError,
    retry: () => void daily.refetch(),
    /** Null opens the next clue without a guess. */
    guess: send.mutate,
    startPractice: () => start.mutate(),
    busy: send.isPending || start.isPending,
    /** The last guess or start didn't reach the server. */
    lost: send.isError || start.isError,
  };
}

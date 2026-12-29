// The route handles, merged: each field comes from the deepest route that sets it.
import { useMemo } from 'react';
import { useMatches, type UIMatch } from 'react-router';
import type { ShellHandle } from '../../lib/shell/index.ts';

export function mergeHandles(matches: readonly Pick<UIMatch, 'handle'>[]): ShellHandle {
  return matches.reduce<ShellHandle>(
    (out, m) => ({ ...out, ...(m.handle as ShellHandle | undefined) }),
    {},
  );
}

export function useShellHandle(): ShellHandle {
  const matches = useMatches();
  return useMemo(() => mergeHandles(matches), [matches]);
}

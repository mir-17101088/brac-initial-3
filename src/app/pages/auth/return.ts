// Where a person goes after signing in: the page they came from, handed over in location.state.
import { toReturnState, type ReturnState } from '../../../auth/index.ts';
import { PATHS } from '../../../lib/paths/index.ts';

const WAY_IN: readonly string[] = [PATHS.signin, PATHS.signup, PATHS.forgot, PATHS.authCallback];

/** Only a page of this app and none of the sign-in pages; anything else means home. */
export function returnOf(state: unknown): ReturnState {
  const to = toReturnState((state as { returnTo?: unknown } | null)?.returnTo);
  return to && !WAY_IN.includes(to.path.split(/[?#]/)[0] ?? '')
    ? to
    : { path: PATHS.home, scrollY: 0 };
}

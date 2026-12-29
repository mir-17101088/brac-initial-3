import { NavigationType, useNavigationType } from 'react-router';

/** How many entries of ours lie behind this one (React Router numbers them in history.state). */
export const depth = (): number => (window.history.state as { idx?: number } | null)?.idx ?? 0;

/** The page was reached with Back or Forward, so it should look as it was left. */
export function useReturning(): boolean {
  return useNavigationType() === NavigationType.Pop && depth() > 0;
}

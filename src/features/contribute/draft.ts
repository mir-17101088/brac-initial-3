import type { Schema, Trace } from '../../api/index.ts';
import { onMine, readMine, writeMine } from '../../lib/storage/mine.ts';

// The unfinished report stays on this phone until it is sent, each account's apart.
const KEY = 'bd.draft.contribute';
export interface Draft {
  kind: Schema<'CorrectionKind'> | null;
  district: string;
  section: Schema<'CorrectionSection'>;
  text: string;
  link: string;
  trace: Trace;
}
export const EMPTY: Draft = {
  kind: null,
  district: '',
  section: 'intro',
  text: '',
  link: '',
  trace: {},
};

export const readDraft = (): Draft => ({ ...EMPTY, ...(readMine(KEY) as Partial<Draft> | null) });
export const writeDraft = (d: Draft): void => writeMine(KEY, d);
export const clearDraft = (): void => writeMine(KEY, {});
/** Nothing is kept any more: sent from outside the page after signing in, or another account is here. */
export const onDraftGone = (then: () => void): (() => void) =>
  onMine(() => {
    if (readMine(KEY) === null) then();
  });

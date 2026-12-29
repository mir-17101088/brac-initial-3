// A text to BRAC lies in its draft until it has arrived. The page that sends it empties the draft itself;
// this is for a text that is sent from outside its page, after signing in.
import { readMine, writeMine } from './mine.ts';

const fields = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null ? { ...v } : {};
const textOf = (draft: unknown): string => {
  const text = typeof draft === 'string' ? draft : fields(draft).text;
  return typeof text === 'string' ? text.trim() : '';
};

/** `path` and `body` of what has arrived. A draft that was changed meanwhile stays. */
export function endDraft(path: string, body: Readonly<Record<string, unknown>> = {}): void {
  if (path === '/me/stories') {
    const drafts = fields(readMine('bd.draft.story'));
    const id = String(body.district_id);
    if (textOf(drafts[id]) !== body.text) return;
    delete drafts[id];
    writeMine('bd.draft.story', drafts);
  } else if (path === '/me/corrections') {
    if (textOf(readMine('bd.draft.contribute')) === (body.text ?? ''))
      writeMine('bd.draft.contribute', {});
  }
}

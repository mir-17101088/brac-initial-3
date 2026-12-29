// Private notes about a district. They stay on this phone, each account's apart (storage/mine.ts).
import { readMine, useMine, writeMine } from './storage/mine.ts';

const KEY = 'bd.notes';
type Notes = Record<string, string>;

const from = (v: unknown): Notes => (v && typeof v === 'object' ? (v as Notes) : {});

export const readNotes = (): Notes => from(readMine(KEY));

export function keepNote(id: string, text: string): void {
  const notes = { ...readNotes() };
  if (text.trim()) notes[id] = text;
  else delete notes[id];
  writeMine(KEY, notes);
}

export const useNotes = (): Notes => from(useMine(KEY));

/** The note about one district. Right also after somebody has signed in on the open page. */
export function useNote(id: string): [string, (text: string) => void] {
  return [useNotes()[id] ?? '', (text) => keepNote(id, text)];
}

// The table of searches in api/search-cases.json, checked against the answer of any server: the
// sample server (tests/mock-api/search.test.ts) and a real one (live.test.ts).
import table from '../../api/search-cases.json';
import type { Schema } from '../../src/api/types.ts';

export type SearchAnswer = Pick<Schema<'ServicePointSearch'>, 'total' | 'near'> & {
  items: readonly { id: string; name: string }[];
};
export interface SearchCase {
  q: string;
  why: string;
  first?: readonly string[];
  among?: readonly string[];
  not?: readonly string[];
  near?: boolean;
  none?: boolean;
}
export const searchCases: readonly SearchCase[] = table.cases;

/** "907 Rajbari Sadar" is the centre 907; the name is there for the reader. */
export const idOf = (centre: string) => centre.slice(0, centre.indexOf(' '));

/** What is wrong with an answer, in words; empty when it is right. */
export function wrongWith(c: SearchCase, { items, total, near }: SearchAnswer): string[] {
  const ids = items.map((p) => p.id);
  const top = items[0] ? `${items[0].id} ${items[0].name}` : 'nothing';
  const wrong: string[] = [];
  if (c.none && (total || ids.length)) wrong.push(`finds ${total}, first ${top}`);
  if (c.first && !c.first.some((x) => idOf(x) === ids[0]))
    wrong.push(`first is ${top}, not ${c.first.join(' or ')}`);
  for (const x of c.among ?? []) if (!ids.includes(idOf(x))) wrong.push(`${x} is missing`);
  for (const x of c.not ?? []) if (ids.includes(idOf(x))) wrong.push(`${x} is not meant`);
  if (near !== !!c.near) wrong.push(`near is ${near}`);
  if (ids.length > 20 || total < ids.length) wrong.push(`${ids.length} items of ${total}`);
  return wrong;
}

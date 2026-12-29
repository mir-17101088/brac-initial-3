// The 60-second game: which districts come up, and in what order. Big ones first, so that
// everyone gets a start; the small ones wait for the good players.
import type { AtlasDistrict } from '../../api/index.ts';
import { openBag, type BagOptions } from '../../lib/game/bag.ts';

export const SECONDS = 60;

export type Sized = Pick<AtlasDistrict, 'id'> & { size: number };

/**
 * The next district: 28 big ones, then 22 middling, then 14 small. Each size is a bag of its own that
 * goes on where the last game stopped, so a new game starts with districts that have not come up lately.
 */
export function drawDistrict(
  list: readonly Sized[],
  asked: readonly string[],
  options: BagOptions = {},
): string | undefined {
  if (asked.length >= list.length) return undefined;
  const by = list.slice().sort((a, b) => b.size - a.size);
  const size = asked.length < 28 ? 0 : asked.length < 50 ? 1 : 2;
  const group = [by.slice(0, 28), by.slice(28, 50), by.slice(50)][size]!.map((d) => d.id);
  // When the bag is filled again in the middle of a game, what this game has not asked goes first.
  return openBag(`dash${size}`, group, options).draw((id) => (asked.includes(id) ? 1 : 0));
}

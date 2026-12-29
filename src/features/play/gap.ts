import { bn } from '../../lib/format/index.ts';

interface Row {
  rank: number;
  points: number;
  me: boolean;
}

/** What it takes to move up: a visible next step, from the rows the list already shows. */
export function gapLine(me: Row, rows: readonly Row[]): string {
  if (me.rank === 1) return 'আপনি এখন সবার আগে।';
  const above = rows.filter((r) => !r.me && r.points > me.points);
  const next = above[above.length - 1];
  if (!next) return 'আর একটু এগোলেই প্রথম দশে।';
  // Equal points share a place, so catching up is enough.
  return `আর ${bn(next.points - me.points)} পয়েন্ট পেলে ${bn(next.rank)} নম্বরে উঠবেন।`;
}

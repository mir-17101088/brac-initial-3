// The centres a search has found, as a group for PlaceSearch, with one line that says how the search
// stands. The search page and the journey picker say it in the same words.
import type { ReactNode } from 'react';
import { count } from '../../lib/format/index.ts';
import type { PlaceGroup, PlaceRow } from './PlaceSearch.tsx';

/** What useOfficeSearch() in src/api knows. */
interface Search<T> {
  state: 'idle' | 'searching' | 'found' | 'failed' | 'offline';
  items: readonly T[];
  total: number;
  near: boolean;
  old: boolean;
  ask: () => void;
}

function noteOf({ state, items, total, near }: Search<unknown>): string {
  if (state === 'searching') return 'খোঁজা হচ্ছে';
  if (state === 'failed') return 'কেন্দ্র খোঁজা গেল না।';
  if (state === 'offline') return 'ইন্টারনেট নেই। সংযোগ ফিরলে কেন্দ্র খোঁজা হবে।';
  if (!total) return 'এই নামে কোনো কেন্দ্র নেই।';
  const first = total > items.length ? `, নিচে প্রথম ${count(items.length)}` : '';
  if (near) return `সব শব্দ মেলে এমন কেন্দ্র নেই। কাছাকাছি আছে ${count(total)}${first}।`;
  return first
    ? `${count(total)} পাওয়া গেছে${first}। উপজেলা বা জেলার নাম যোগ করলে তালিকা ছোট হবে।`
    : `${count(total)} পাওয়া গেছে।`;
}

export function officeGroup<T>(search: Search<T>, row: (office: T) => PlaceRow): PlaceGroup {
  if (search.state === 'idle') return { rows: [] };
  return {
    title: 'কেন্দ্র',
    note: noteOf(search),
    rows: search.items.map(row),
    old: search.old,
    near: search.near,
    none: search.state === 'found' && !search.total,
    ...(search.state === 'failed' ? { again: search.ask } : {}),
  };
}

/** Said when neither a district nor a centre fits. */
export function nothingFound(text: string): ReactNode {
  const typed = text.trim();
  if (!typed) return null;
  if (typed.length < 2) return 'কেন্দ্র খুঁজতে আরও একটি অক্ষর লিখুন।';
  return (
    <>
      <p>{`"${typed}" দিয়ে কিছু পাওয়া যায়নি।`}</p>
      <p>
        বানান দেখে নিন, বা শুধু নামের প্রথম অংশ লিখুন। কোড, উপজেলা বা ধরন দিয়েও খোঁজা যায়, যেমন
        সাভার ব্যাংক।
      </p>
    </>
  );
}

// What the person at this phone keeps on it, and a way to delete all of it.
import { useEffect, useState } from 'react';
import { bn } from '../../lib/format/index.ts';
import { readBest } from '../../lib/game/best.ts';
import { readNotes } from '../../lib/notes.ts';
import { readRecent } from '../../lib/recent.ts';
import { onMine, readMine, wipeMine } from '../../lib/storage/mine.ts';
import { countPhotos, wipePhotos } from '../../lib/storage/photos.ts';
import { Confirm } from '../../ui/kit/Confirm.tsx';
import { toast } from '../../ui/kit/Toast.tsx';

const size = (v: object | null) => Object.keys(v ?? {}).length;

/** In words, most personal first: "৩টি নোট", "৫টি ছবি". */
async function listMine(): Promise<string[]> {
  const photos = await countPhotos();
  const report = readMine('bd.draft.contribute') as { text?: string } | null;
  const drafts = size(readMine('bd.draft.story') as object) + (report?.text ? 1 : 0);
  return [
    [size(readNotes()), 'নোট'] as const,
    [photos.visits + photos.drafts, 'ছবি'] as const,
    [drafts, 'অসমাপ্ত লেখা'] as const,
  ]
    .filter(([n]) => n > 0)
    .map(([n, what]) => `${bn(n)}টি ${what}`)
    .concat(readRecent().length ? ['শেষ দেখা কয়েকটি পাতা'] : [])
    .concat(size(readBest()) ? ['খেলার সেরা ফল'] : []);
}

export function PhoneData({ guest }: { guest: boolean }) {
  const [list, setList] = useState<string[]>();
  useEffect(() => {
    let live = true;
    const read = () => void listMine().then((l) => live && setList(l));
    read();
    const off = onMine(read);
    return () => {
      live = false;
      off();
    };
  }, []);
  if (!list) return null;
  return (
    <section className="card">
      <h2>এই ফোনে আমার যা আছে</h2>
      {list.length ? (
        <>
          <p>{list.join(', ')}।</p>
          {guest ? null : (
            <p className="small">সাইন আউট করলে এগুলো আর কেউ দেখে না। আবার সাইন ইন করলে ফিরে আসে।</p>
          )}
          <Confirm
            ask={
              guest
                ? 'মুছে ফেললে আর ফেরানো যাবে না।'
                : 'মুছে ফেললে আর ফেরানো যাবে না। সিল আর পয়েন্ট থেকে যাবে।'
            }
            yes="মুছে ফেলুন"
            onYes={() => {
              wipeMine();
              void wipePhotos().then(() => toast('মুছে ফেলা হয়েছে'));
            }}
          >
            এই ফোন থেকে মুছুন
          </Confirm>
        </>
      ) : (
        <p>কিছু রাখা নেই।</p>
      )}
    </section>
  );
}

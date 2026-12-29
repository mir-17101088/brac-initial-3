import type { Area } from './areas.ts';

/** An upazila's name; in English while BRAC has given no Bangla one. */
export function AreaName({ a }: { a: Area }) {
  return (
    <>
      {a.bangla ? a.name : <span lang="en">{a.name}</span>}
      {a.part ? `, ${a.part}` : ''}
    </>
  );
}

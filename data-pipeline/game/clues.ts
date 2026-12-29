// The clue templates. Each one is a sentence and a test: the test says whether the sentence is true of
// a district, so the script can prove a clue true and count for how many other districts it holds.
import { bn } from '../../src/lib/format/index.ts';
import { DIRECTIONS, directionOf, RIVERS, type PlaceFacts, type River } from './places.ts';

export type Truth = 'yes' | 'no' | 'maybe';
export interface Statement {
  /** Clues of one kind never meet in one set. */
  kind: string;
  text: string;
  /** "maybe" counts as true for the others, and is never said of the district itself. */
  test: (p: PlaceFacts) => Truth;
}

const yes = (b: boolean): Truth => (b ? 'yes' : 'no');
/** Said only where the nearest limit is well away. */
const FAR = [50, 100, 150, 200, 250];
const CLEAR = { km: 5, degrees: 14, total: 3 };
const FLAT_LISTS = ['haor', 'coast', 'hills'];
const LISTS: Readonly<Record<string, string>> = {
  haor: 'সরকারি তালিকায় এটি হাওরের জেলা।',
  coast: 'সরকারি তালিকায় এটি উপকূলের জেলা।',
  hills: 'এটি পাহাড়ি জেলা।',
};
const ENDS = ['গঞ্জ', 'পুর'];
/** BRAC's own list proves that something is there, not that it is missing: only the first is said. */
const CENTRES: Readonly<Record<string, string>> = {
  aarong: 'এ জেলায় আড়ংয়ের কেন্দ্র আছে।',
  blc: 'এ জেলায় ব্র্যাকের লার্নিং সেন্টার (বিএলসি) আছে।',
  csp: 'এ জেলায় ব্র্যাকের কাস্টমার সার্ভিস পয়েন্ট আছে।',
  mig: 'এ জেলায় ব্র্যাকের মাইগ্রেশন সেবাকেন্দ্র আছে।',
  aaf: 'এ জেলায় আয়েশা আবেদ ফাউন্ডেশনের কেন্দ্র আছে।',
  legal: 'এ জেলায় ব্র্যাকের আইনি সহায়তা কেন্দ্র আছে।',
};

export interface Country {
  places: readonly PlaceFacts[];
  byId: ReadonlyMap<string, PlaceFacts>;
}
export const country = (places: readonly PlaceFacts[]): Country => ({
  places,
  byId: new Map(places.map((p) => [p.id, p])),
});

/** The first letter as it is read aloud: রা and রং both start with র. */
export const firstLetter = (name: string): string => name.normalize('NFC')[0]!;

/** Everything the templates can say about one district. */
export function statementsFor(p: PlaceFacts, { places, byId }: Country): Statement[] {
  const out: Statement[] = [];
  const say = (kind: string, text: string, test: Statement['test']) =>
    out.push({ kind, text, test });
  const name = (id: string) => byId.get(id)!.name;

  // Where it is.
  if (p.name === p.division.name)
    say('division', 'এই জেলার নামেই একটি বিভাগ আছে।', (q) => yes(q.name === q.division.name));
  else
    say('division', `জেলাটি ${p.division.name} বিভাগে।`, (q) =>
      yes(q.division.id === p.division.id),
    );
  const inDivision = (q: PlaceFacts) =>
    places.filter((r) => r.division.id === q.division.id).length;
  say('division-size', `এর বিভাগে জেলা মোট ${bn(inDivision(p))}টি।`, (q) =>
    yes(inDivision(q) === inDivision(p)),
  );
  const d = p.fromDhaka;
  if (d) {
    const { i, off } = directionOf(d.bearing);
    if (off <= CLEAR.degrees)
      say('direction', `ঢাকা থেকে জেলা শহরটি ${DIRECTIONS[i]} দিকে।`, (q) =>
        yes(!!q.fromDhaka && directionOf(q.fromDhaka.bearing).i === i),
      );
    const about = Math.round(d.km / 10) * 10;
    say('distance', `ঢাকা থেকে জেলা শহর সোজা পথে ~${bn(about)} কিমি।`, (q) =>
      yes(!!q.fromDhaka && Math.abs(q.fromDhaka.km - about) <= 10),
    );
    const beyond = FAR.filter((k) => d.km > k + CLEAR.km).pop();
    if (beyond)
      say('distance', `ঢাকা থেকে সোজা পথে ${bn(beyond)} কিমির বেশি দূরে।`, (q) =>
        yes(!!q.fromDhaka && q.fromDhaka.km > beyond),
      );
    const within = FAR.find((k) => d.km < k - CLEAR.km);
    if (within)
      say('distance', `ঢাকা থেকে সোজা পথে ${bn(within)} কিমির মধ্যে।`, (q) =>
        yes(!!q.fromDhaka && q.fromDhaka.km < within),
      );
  }

  // Borders, water, railway.
  say('border', p.border ? 'এটি সীমান্তের জেলা।' : 'এ জেলার কোনো পাশে অন্য দেশ নেই।', (q) =>
    yes(!!q.border === !!p.border),
  );
  p.landscapes.forEach(
    (l) => LISTS[l] && say('land', LISTS[l], (q) => yes(q.landscapes.includes(l))),
  );
  const flat = (q: PlaceFacts) => !q.landscapes.some((l) => FLAT_LISTS.includes(l));
  if (flat(p)) say('land', 'এটি হাওর, পাহাড় বা উপকূলের জেলা নয়।', (q) => yes(flat(q)));
  const touches = (q: PlaceFacts, r: River): Truth =>
    q.doubt.includes(r) ? 'maybe' : yes(q.rivers.includes(r));
  p.rivers.forEach((r) =>
    say('river', `${RIVERS[r]} নদী এ জেলা ছুঁয়ে বয়ে গেছে।`, (q) => touches(q, r)),
  );
  if (!p.rivers.length && !p.doubt.length)
    say('river', 'পদ্মা, মেঘনা, যমুনা, তিস্তা: কোনোটিই এ জেলা ছোঁয়নি।', (q) =>
      q.rivers.length ? 'no' : q.doubt.length ? 'maybe' : 'yes',
    );
  if (p.rail === 0)
    say('rail', 'এ জেলায় রেললাইন নেই।', (q) => (q.rail === null ? 'maybe' : yes(q.rail === 0)));

  // Its neighbours.
  if (!p.cornered)
    say('neighbour-count', `এ জেলার সীমানা মিলেছে ${bn(p.neighbours.length)}টি জেলার সঙ্গে।`, (q) =>
      yes(q.neighbours.length === p.neighbours.length),
    );
  p.neighbours.forEach((a, i) => {
    say('neighbour', `পাশের একটি জেলা ${name(a)}।`, (q) => yes(q.neighbours.includes(a)));
    p.neighbours.slice(i + 1).forEach((b) => {
      say('neighbour', `এক পাশে ${name(a)} জেলা, আরেক পাশে ${name(b)}।`, (q) =>
        yes(q.neighbours.includes(a) && q.neighbours.includes(b)),
      );
    });
  });

  // Its upazilas.
  const n = p.upazilaCount;
  if (n !== null)
    say('upazila-count', `এ জেলায় ${bn(n)}টি উপজেলা।`, (q) =>
      q.upazilaCount === null ? 'maybe' : yes(q.upazilaCount === n),
    );
  p.upazilas.forEach((u) =>
    say('upazila', `এখানকার একটি উপজেলার নাম ${u}।`, (q) => yes(q.upazilas.includes(u))),
  );

  // BRAC there.
  Object.entries(CENTRES).forEach(([type, text]) => {
    if (p.points[type]) say('centres', text, (q) => yes(!!q.points[type]));
  });
  if (p.total > 100 + CLEAR.total)
    say('centre-count', 'ব্র্যাকের তালিকায় এ জেলায় ১০০টির বেশি কেন্দ্র।', (q) =>
      yes(q.total > 100),
    );
  if (p.total < 30 - CLEAR.total)
    say('centre-count', 'ব্র্যাকের তালিকায় এ জেলায় ৩০টির কম কেন্দ্র।', (q) => yes(q.total < 30));

  // The farthest, the biggest, the smallest. Measured on our outlines; the official areas agree.
  const best = (key: (q: PlaceFacts) => number, count = 1) =>
    [...places].sort((a, b) => key(a) - key(b)).slice(0, count);
  const extreme = (text: string, key: (q: PlaceFacts) => number, count = 1) => {
    const top = best(key, count);
    if (top.includes(p)) say(count > 1 ? 'area' : 'edge', text, (q) => yes(top.includes(q)));
  };
  extreme('দেশের সবচেয়ে উত্তরের জেলা এটি।', (q) => q.reach.north);
  extreme('দেশের সবচেয়ে দক্ষিণের জেলা এটি।', (q) => -q.reach.south);
  extreme('দেশের সবচেয়ে পশ্চিমের জেলা এটি।', (q) => q.reach.west);
  extreme('দেশের সবচেয়ে পূর্বের জেলা এটি।', (q) => -q.reach.east);
  extreme('আয়তনে দেশের সবচেয়ে বড় পাঁচ জেলার একটি।', (q) => -q.area, 5);
  extreme('আয়তনে দেশের সবচেয়ে ছোট তিন জেলার একটি।', (q) => q.area, 3);

  // Its name, without saying it.
  const ending = ENDS.find((e) => p.name.endsWith(e));
  if (ending) say('name', `জেলার নামের শেষে আছে ‘${ending}’।`, (q) => yes(q.name.endsWith(ending)));
  const letter = firstLetter(p.name);
  if (places.filter((q) => firstLetter(q.name) === letter).length >= 4)
    say('name', `জেলার নামের প্রথম অক্ষর ‘${letter}’।`, (q) => yes(firstLetter(q.name) === letter));
  return out;
}

/** For how many of the 64 it is true; a "maybe" counts, so nobody is sure too early. */
export const trueFor = (s: Statement, { places }: Country): number =>
  places.filter((q) => s.test(q) !== 'no').length;

/** 1 is the hardest, said first: it leaves the most districts. */
export const tierOf = (count: number): 1 | 2 | 3 | 4 =>
  count >= 18 ? 1 : count >= 8 ? 2 : count >= 3 ? 3 : 4;

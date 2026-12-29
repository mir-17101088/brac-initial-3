// The rule behind GET /service-points/search: centres by the words people type, in any order and in
// either script. The reference for the back end, without imports from the app. What it must find
// stands in api/search-cases.json, the rule in words in docs/BACKEND-HANDOVER.md.
//
// Everything is worked out once, when a centre is added: the vocabulary, and for each centre the
// numbers of its words. A search compares the typed words with the vocabulary, then looks up every
// centre.
import { sounds, type Sound } from './sound.ts';
import { isNumber, NO, SAME, SOUND, START, Vocabulary } from './vocabulary.ts';
import { COMMON, EMPTY, KIND_WORDS, OFFICE, SPELT, wordsOf } from './words.ts';

export interface Centre {
  id: string;
  code: string | null;
  name: string;
  type: string;
  kind: string;
  district_id: string;
  upazila: string;
  area: string | null;
}
export interface Found<T> {
  items: T[];
  /** All that fit, also those that are not sent. */
  total: number;
  /** No centre has every word: these have the most of them, or nearly the same letters. */
  near: boolean;
}
const LIMIT = 20;
const MOST_WORDS = 8;

/** A centre as numbers of words. */
interface Entry<T> {
  centre: T;
  name: readonly number[];
  code: readonly number[];
  area: readonly number[];
  district: readonly number[];
  kind: readonly number[];
  /** The name in one piece, with and without the words that say nothing. */
  title: number;
  whole: number;
  /** What the name begins with. */
  first: readonly number[];
  /** The code in one piece: brac203. */
  codeText: string;
  office: boolean;
}

/** Old names of a district sound like the usual one: Comilla and Cumilla, সিলেট and Sylhet. */
function otherNames(districts: Iterable<readonly string[]>): Map<string, Sound> {
  const all = new Map<string, Sound>();
  for (const names of districts) {
    const [usual] = sounds(wordsOf(names[0] ?? '').join(''));
    for (const name of names) {
      const letters = wordsOf(name).join('');
      // Nawabganj is an old name of Chapainawabganj, but also a place of its own.
      const part = usual?.short.includes(sounds(letters)[0]?.short ?? '');
      if (usual && !part) all.set(letters, usual);
    }
  }
  for (const [word, as] of Object.entries(SPELT)) all.set(word.normalize('NFC'), sounds(as)[0]!);
  return all;
}

/** The same list is made once for all centres of a place or a kind. */
const once = (make: (key: string) => number[]) => {
  const made = new Map<string, number[]>();
  return (key: string): number[] => {
    const known = made.get(key);
    if (known) return known;
    const list = [...new Set(make(key))];
    made.set(key, list);
    return list;
  };
};

const best = (list: readonly number[], fits: Uint8Array): number => {
  let b: number = NO;
  for (const n of list) if (fits[n]! < b) b = fits[n]!;
  return b;
};

export function centreIndex<T extends Centre>(
  /** By id: every name of a district as people write it, the official English one first. */
  districts: ReadonlyMap<string, readonly string[]>,
  /** By type: its Bangla name. */
  types: ReadonlyMap<string, string>,
): { add: (centres: readonly T[]) => void; find: (text: string) => Found<T> } {
  const words = new Vocabulary(otherNames(districts.values()));
  const named = (all: readonly string[]) => all.filter((w) => !EMPTY.has(w));
  /** Each word, and each two neighbours as one: Shib Char is also Shibchar. Not Balia (C). */
  const read = (all: readonly string[], own = named(all)): number[] => [
    ...all.map((w) => words.add(w)),
    ...own.slice(1).flatMap((w, i) => {
      const before = own[i]!;
      const pair = w.length > 1 === before.length > 1 || words.isName(before + w);
      return pair ? [words.add(before, w)] : [];
    }),
  ];
  const areaWords = once((text) => read(wordsOf(text)));
  const districtWords = once((id) => (districts.get(id) ?? []).flatMap((d) => read(wordsOf(d))));
  const kindWords = once((key) => {
    const [type = '', kind = ''] = key.split('|');
    const everyday = [...(KIND_WORDS[type] ?? []), ...(KIND_WORDS[kind] ?? [])];
    return [types.get(type) ?? '', kind, ...everyday].flatMap((t) =>
      wordsOf(t).map((w) => words.add(w)),
    );
  });
  const places = new Set<number>();
  const kinds = new Set<number>();
  const entries: Entry<T>[] = [];
  const entryOf = (c: T): Entry<T> => {
    const all = wordsOf(c.name);
    const left = named(all);
    const own = left.length ? left : all;
    const code = wordsOf(c.code ?? '');
    const e = {
      centre: c,
      name: read(all, left),
      code: code.filter((w) => !EMPTY.has(w)).map((w) => words.add(w)),
      area: [...areaWords(c.upazila), ...areaWords(c.area ?? '')],
      district: districtWords(c.district_id),
      kind: kindWords(`${c.type}|${c.kind}`),
      title: words.add(...all),
      whole: words.add(...own),
      first: [own.slice(0, 1), own.slice(0, 2), all.slice(0, 1)].map((w) => words.add(...w)),
      codeText: code.join(''),
      office: /\boffice\b/i.test(c.kind),
    };
    for (const n of e.area) places.add(n);
    for (const n of e.district) places.add(n);
    for (const n of e.kind) kinds.add(n);
    return e;
  };
  const isPlace = (word: string) => words.has(word) && places.has(words.add(word));

  const find = (text: string): Found<T> => {
    const all = wordsOf(text).slice(0, MOST_WORDS);
    const names = all.filter((w) => !EMPTY.has(w) && !OFFICE.has(w));
    const typed = names.length ? names : all;
    if (!typed.length) return { items: [], total: 0, near: false };
    const officeFirst = names.length > 0 && all.some((w) => OFFICE.has(w));
    const code = all.join('');
    const others = all.filter((w) => !typed.includes(w)).map((w) => words.fit([w], isPlace));

    const fits = typed.map((w) => words.fit([w], isPlace));
    const whole = typed.length > 1 ? words.fit(typed, isPlace) : fits[0]!;
    // Two words that make one in the list, "bangla bazar" for Banglabazar, are both found there.
    typed.slice(1).forEach((w, i) => {
      const pair = words.fit([typed[i]!, w], isPlace);
      for (let n = 0; n < pair.length; n++) {
        if (pair[n]! < fits[i]![n]!) fits[i]![n] = pair[n]!;
        if (pair[n]! < fits[i + 1]![n]!) fits[i + 1]![n] = pair[n]!;
      }
    });
    const isKind = fits.map((f) => [...kinds].some((n) => f[n]! <= SOUND));
    /** What finding only this word is worth, when no centre has them all. */
    const worth = typed.map((w, i) =>
      w.length < 3 || isNumber(w) || COMMON.has(w) ? 0 : isKind[i] ? 1 : 10,
    );

    const look = (every: boolean) => {
      const found: { e: Entry<T>; value: number; order: number }[] = [];
      for (const e of entries) {
        let [has, value, cost, also] = [0, 0, 0, 0];
        /** Words in the name, those of them that say more than its district, words only in the place. */
        let [inName, telling, onlyPlace] = [0, 0, 0];
        for (let i = 0; i < typed.length; i++) {
          const f = fits[i]!;
          // Mirpur 1 is not Mirpur 10. Only of a code the start is enough, from three digits on.
          const number = isNumber(typed[i]!);
          const whole = (x: number) => (number && x !== SAME ? NO : x);
          const code = best(e.code, f);
          const part = typed.length === 1 || typed[i]!.length > 2;
          const name = Math.min(whole(best(e.name, f)), part ? code : whole(code));
          const place = Math.min(whole(best(e.area, f)), best(e.district, f) + 0.5);
          // Two letters are not a kind of centre, unless they are all: চা, TB.
          let kind = best(e.kind, f);
          if (kind > SOUND && (kind !== START || typed[i]!.length < 3)) kind = NO;
          const fit = name < NO ? name : place < NO ? place : kind;
          if (fit === NO) {
            if (every) break;
            continue;
          }
          has++;
          value += worth[i]!;
          // The better of the two: typed in Bangla, a name fits by sound only, the place letter by letter.
          cost += Math.min(fit, place);
          if (name < NO) {
            inName++;
            if (best(e.district, f) > SOUND || best(e.area, f) <= SOUND) telling++;
            if (place < NO) also++;
            if (kind < NO) also++;
          } else if (place < NO) onlyPlace++;
        }
        if (every ? has < typed.length : !value) continue;
        const sameCode = e.codeText !== '' && e.codeText === code;
        const byCode =
          sameCode || (e.code.length > 0 && fits.every((f) => best(e.code, f) === SAME));
        let rank = 6;
        if (byCode) rank = 0;
        else if (whole[e.whole]! <= SOUND || whole[e.title]! <= SOUND) rank = 1;
        else if (inName === typed.length) rank = best(e.first, fits[0]!) < NO ? 2 : 3;
        // In "Mohammadpur Dhaka" the district only says where: "MRSC Dhaka" is not found by its name.
        else if (telling || (inName && !onlyPlace)) rank = 4;
        else if (inName || onlyPlace) rank = 5;
        const order =
          (typed.length - has) * 1e6 +
          (officeFirst && !e.office ? 1e5 : 0) +
          rank * 1e4 +
          (byCode && !sameCode ? 100 : 0) +
          cost * 100 -
          (whole[e.title]! < NO ? 50 : 0) -
          also -
          others.filter((f) => best(e.name, f) <= SOUND).length;
        found.push({ e, value, order });
      }
      return found;
    };

    let found = look(true);
    const near = !found.length;
    if (near) {
      typed.forEach((w, i) => words.loosen(w, fits[i]!));
      found = look(false);
      const most = found.reduce((m, f) => Math.max(m, f.value), 0);
      found = found.filter((f) => f.value === most);
    }
    const byName = (a: string, b: string) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
    found.sort(
      (a, b) =>
        a.order - b.order ||
        byName(a.e.centre.name, b.e.centre.name) ||
        byName(a.e.centre.id, b.e.centre.id),
    );
    return {
      items: found.slice(0, LIMIT).map((f) => f.e.centre),
      total: found.length,
      near: near && found.length > 0,
    };
  };
  return { add: (centres) => void entries.push(...centres.map(entryOf)), find };
}

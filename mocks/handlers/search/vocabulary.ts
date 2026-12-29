// Each different word of the list of centres, once, with its number and its sound; and which of them
// a typed word fits.
import { apart, consonants, sounds, together, type Sound } from './sound.ts';
import { ENDINGS } from './words.ts';

/** How a typed word fits a word of the list; lower is better. */
export const [SAME, SOUND, START, START_SOUND, NEARLY, NO] = [0, 1, 2, 3, 4, 9] as const;

export const isNumber = (w: string) => /^\d/.test(w);
const isBangla = (w: string) => /[\u0980-\u09ff]/.test(w);
const bonesOf = (short: string) => short.replace(/[aiu]/g, '');
const SILENT: Sound = { short: '', open: '-' };
/** In how many places the open vowels may differ: Bera is not Boro, but Jhalokati is Jhalkathi. */
const slack = (short: string) => {
  const n = consonants(short);
  return n < 3 ? 0 : n < 6 ? 1 : 2;
};

/** One vowel more, less or other, for two words with the same consonants: Begumganj, বেগমগঞ্জ. */
function oneVowelApart(a: string, b: string): boolean {
  let [i, j, apart] = [0, 0, 0];
  while (i < a.length || j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      if (++apart > 1) return false;
      if ('aiu'.includes(a[i] ?? '-')) i++;
      if ('aiu'.includes(b[j] ?? '-')) j++;
    }
  }
  return true;
}

export class Vocabulary {
  /** Other names that sound like the usual one: comilla (Cumilla), সিলেট (Sylhet). */
  private readonly renamed: ReadonlyMap<string, Sound>;
  private readonly letters: string[] = [];
  private readonly bangla: boolean[] = [];
  private readonly sound: Sound[] = [];
  private readonly numbers = new Map<string, number>();
  private readonly sounds = new Map<string, readonly Sound[]>();
  /** Shorter lists to look through: by first letter, by first letter of the sound, by consonants. */
  private readonly byLetter = new Map<string, number[]>();
  private readonly bySound = new Map<string, number[]>();
  private readonly byBones = new Map<string, number[]>();

  constructor(renamed: ReadonlyMap<string, Sound>) {
    this.renamed = renamed;
  }

  /** The number of a word, or of several as one: Shib Char is also Shibchar. */
  add(...words: readonly string[]): number {
    const letters = words.join('');
    const known = this.numbers.get(letters);
    if (known !== undefined) return known;
    const n = this.letters.push(letters) - 1;
    const s = this.renamed.get(letters) ?? this.usual(words);
    this.sound.push(s);
    this.bangla.push(isBangla(letters));
    this.numbers.set(letters, n);
    const put = (lists: Map<string, number[]>, key: string | undefined) => {
      if (!key) return;
      const l = lists.get(key);
      if (l) l.push(n);
      else lists.set(key, [n]);
    };
    put(this.byLetter, letters[0]);
    put(this.bySound, s.short[0]);
    put(this.byBones, bonesOf(s.short));
    return n;
  }

  has(word: string): boolean {
    return this.numbers.has(word);
  }

  /** Another name of a district: bbaria (B. Baria). */
  isName(word: string): boolean {
    return this.renamed.has(word);
  }

  /** The sounds of one word, worked out once. */
  private heard(word: string): readonly Sound[] {
    let all = this.sounds.get(word);
    if (!all) {
      const usual = this.renamed.get(word);
      all = usual ? [usual] : sounds(word);
      this.sounds.set(word, all);
    }
    return all;
  }

  /** How a word of the list sounds: of several ways the usual one. */
  private usual(words: readonly string[]): Sound {
    let all = SILENT;
    for (const w of words) {
      const one = this.heard(w)[0];
      if (!one) return SILENT;
      all = all.short ? together(all, one) : one;
    }
    return all;
  }

  /** Every way in which typed words may sound. */
  private ways(words: readonly string[]): readonly Sound[] {
    const usual = this.renamed.get(words.join(''));
    if (usual) return [usual];
    // Nothing for a word with a number in it: Mirpur 10 must not sound like Mirpur.
    return words
      .map((w) => this.heard(w))
      .reduce<Sound[]>(
        (all, next) => all.flatMap((a) => next.map((b) => (a.short ? together(a, b) : b))),
        [SILENT],
      )
      .filter((s) => s.short);
  }

  /** How a typed word, or neighbours as one, fits each word of the list, by number. */
  fit(typed: readonly string[], isPlace: (word: string) => boolean): Uint8Array {
    const out = new Uint8Array(this.letters.length).fill(NO);
    const word = typed.join('');
    // A number is typed in full. Only a code may be typed in part; the ranking looks after that.
    for (const n of this.byLetter.get(word[0] ?? '') ?? [])
      if (this.letters[n] === word) out[n] = SAME;
      else if (this.letters[n]!.startsWith(word)) out[n] = START;
    if (isNumber(word)) return out;

    const ways = [...this.ways(typed)];
    const last = typed[typed.length - 1]!;
    const place = ENDINGS.map((e) => (last.endsWith(e) ? last.slice(0, -e.length) : ''))
      .map((w) => [...typed.slice(0, -1), w])
      .find((w) => w[w.length - 1] && isPlace(w.join('')));
    if (place) {
      out[this.numbers.get(place.join(''))!] = SAME;
      ways.push(...this.ways(place));
    }
    const bangla = isBangla(word);
    let [whole, english] = [false, false];
    const fits = (n: number) => {
      if (out[n]! > SOUND) out[n] = SOUND;
      whole = true;
      if (!this.bangla[n]) english = true;
    };
    const starts: number[] = [];
    for (const way of ways) {
      // One consonant says too little, except from Bangla to English: চা is Cha.
      if (consonants(way.short) < 2 && !bangla) continue;
      const least = bangla && /[ae]/.test(way.open) ? 2 : 3;
      for (const n of this.bySound.get(way.short[0]!) ?? []) {
        const s = this.sound[n]!;
        if (!s.short.startsWith(way.short)) continue;
        if (apart(way, s, bangla && this.bangla[n]) > slack(way.short)) continue;
        if (s.short.length === way.short.length) fits(n);
        else if (out[n] === NO && consonants(way.short) >= least) starts.push(n);
      }
    }
    // One other vowel in a long word, if no English word fits as it is: Begumganj, বেগমগঞ্জ.
    if (!english && !out.some((x, n) => x === SAME && !this.bangla[n]))
      for (const { short } of ways)
        if (consonants(short) > 4)
          for (const n of this.byBones.get(bonesOf(short)) ?? [])
            if (oneVowelApart(this.sound[n]!.short, short)) fits(n);
    // Savar is a whole word: then Sabrul, which only begins with the same sounds, is not meant.
    if (!whole) for (const n of starts) if (out[n] === NO) out[n] = START_SOUND;
    return out;
  }

  /** Adds the words with the same consonants, for when nothing fits: Mogda (Mugda), Mirpr. */
  loosen(typed: string, fits: Uint8Array): void {
    for (const { short } of this.ways([typed])) {
      const bones = bonesOf(short);
      if (bones.length < 3) continue;
      for (const [key, list] of this.byBones)
        if (key === bones || (bones.length > 3 && key.startsWith(bones)))
          for (const n of list) if (fits[n] === NO) fits[n] = NEARLY;
    }
  }
}

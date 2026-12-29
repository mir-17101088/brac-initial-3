// How a word sounds, whatever the script and the spelling: রাজবাড়ী, Rajbari and Razbari are all
// "rjbri". Names of centres are English, people type Bangla or an English of their own; both sides
// are turned into this before they are compared.
//
// What counts: the consonants, those that sound alike as one, and the vowels i and u. The vowels a, e
// and o are left out, because no two people write them alike (Sadar, Sador; Goalanda, Goalondo) and
// Bangla often doesn't write them at all; only at the start of a word one "a" stands for them. Where
// they stood is kept beside it, so that Bazar and Bozra, Bera and Boro stay apart.
// No imports: the rules are lists, to be carried over to another language as they are.

type Rules = readonly (readonly [RegExp, string])[];
const apply = (s: string, rules: Rules) => rules.reduce((t, [from, to]) => t.replace(from, to), s);

/** C is ch until the end, A the open vowel at the start. */
const LATIN: Rules = [
  [/n[ao]w[ao]b/g, 'nabab'],
  [/^sa?yed/, 'said'],
  [/h[ou]ss?[ae]i?n/g, 'hosen'],
  [/m[ou]ham+[ae]d/g, 'mohamad'],
  [/ch[ao]wk(?!i)/g, 'chok'],
  [/^jhe/, 'jhi'],
  [/d[ao]h[ao]$/, 'da'], // Shilaidaha, Poradoho
  [/x/g, 'ks'],
  [/sch(?=[ou])/g, 'sk'],
  [/tion/g, 'sn'],
  [/d?ge$/, 'j'],
  [/chh?/g, 'C'],
  [/c(?=[eiy])/g, 's'],
  [/ck|[cq]/g, 'k'],
  [/sh/g, 's'],
  [/ph/g, 'f'],
  [/v/g, 'b'],
  [/z/g, 'j'],
  [/([bdgjkt])h/g, '$1'],
  [/ee|ea/g, 'i'],
  [/oo/g, 'u'],
  [/([a-zC])\1+/g, '$1'],
  [/ksm/g, 'ks'], // the silent m of Lakshmipur
  [/ngk/g, 'nk'],
  // h is heard before a vowel only: Bagerhat, but Shahbagh and Jhenaidah.
  [/h(?![aeiouy])/g, ''],
  [/^w/, 'a'],
  [/[aeo]w(?![aeiouy])/g, 'u'],
  [/w/g, ''],
  [/^y/, 'i'],
  [/[aeo]y(?![aeiou])/g, 'i'],
  [/([^aeiou])y(?![aeiou])/g, '$1i'],
  [/y/g, ''],
  [/[aeo]u/g, 'u'],
  [/[aeo]i/g, 'i'],
  [/([^aeiou])e$/, '$1'], // Natore, More
  [/o/g, 'a'],
  [/a+/g, 'a'],
];

const BANGLA: Rules = [
  [/[\u09a1\u09a2]\u09bc/g, 'র'], // ড়, ঢ়
  [/জ্ঞ/g, 'গ'],
  [/[ংঙ]্?[কখ]/g, 'নক'],
  [/[ংঙ]্?[গঘহ]/g, 'ঙ'],
  [/([\u09be-\u09cc][কগজটতদব])হ(?=[\u09be-\u09cc])/g, '$1'], // হাটহাজারী is Hathazari
  [/ঞ(?=্[চছজঝ])/g, 'ন'],
  [/ঞ/g, 'ই'],
  [/([সশষদধতথজহকগ])্ব/g, '$1'], // the silent ব of ঈশ্বরদী
  [/্য(?!\u09bc)/g, ''], // the silent য of ব্যাংক
  [/হ্|হ$/g, ''],
  [/াহ(?![\u09be-\u09cc])/g, 'া'], // শাহবাগ
];
const LETTER: Readonly<Record<string, string>> = Object.fromEntries(
  (
    'ক k খ k গ g ঘ g ঙ ng ং ng চ c ছ c জ j ঝ j ট t ঠ t ড d ঢ d ণ n ত t ৎ t থ t দ d ধ d ন n ' +
    'অ a আ a এ e ও a \u09be a \u09c7 e \u09cb a ' +
    'প p ফ f ব b ভ b ম m য j র r ল l শ s ষ s স s হ h ই i ঈ i ঐ i উ u ঊ u ঔ u ঋ ri ' +
    '\u09cd ~ \u09bf i \u09c0 i \u09c8 i \u09c1 u \u09c2 u \u09cc u \u09c3 ri'
  )
    .split(' ')
    .reduce<[string, string][]>(
      (all, x, i, list) => (i % 2 ? [...all, [list[i - 1]!, x]] : all),
      [],
    ),
);

/** Three sounds of Bangla that English writes in two ways: ক্ষ is ksh in Dakshin and kh in Satkhira;
 * ঁ is n in Chandpur and nothing in Kathalbari; the bare য় is y in Joypur, nothing in Nayanpur. */
function bangla(word: string, ksh: boolean, nasal: boolean, glide: boolean): string {
  const s = apply(word.replace(/ক্ষ(্ম)?/g, ksh ? 'কস' : 'ক'), BANGLA)
    .replace(/ঁ/g, nasal ? 'ন' : '')
    .replace(/\u09af\u09bc(?![\u09be-\u09cc])/g, glide ? 'ই' : '')
    .replace(/\u09af\u09bc/g, '');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    out += LETTER[s[i]!] ?? '';
    // A vowel that is spoken or not: সদর is Sadar, জামতলা is Jamtala.
    if (/[\u0982ক-হ]/.test(s[i]!) && !/[\u09be-\u09cd]/.test(s[i + 1] ?? '')) out += '*';
  }
  // Joined letters that sound alike are one: দ্ধ, ল্ল.
  return out.replace(/([a-z])~\1/g, '$1').replace(/~/g, '');
}

export interface Sound {
  /** Consonants with i and u: "rjbri". */
  short: string;
  /** What stands before each of its letters, and at the end: a (also for o), e, - for nothing, * for
   * an a that may be spoken or not. "-a-a--" for Rajbari, "-**" for বড়. */
  open: string;
}
function sound(s: string): Sound {
  const all = s
    .toLowerCase()
    .replace(/ngg/g, 'ng')
    .replace(/[ae*]+(?=[iu])/g, '') // টাউন and town, রায় and Ray
    .replace(/([iu])\1+/g, '$1')
    .replace(/^[ae*]+/, 'A');
  let [short, open, before] = ['', '', '-'];
  for (const c of all)
    if (c === 'a' || c === 'e' || c === '*') before = c;
    else {
      short += c;
      open += before;
      before = '-';
    }
  return { short: short.toLowerCase(), open: open + before };
}

/** In how many places the open vowels of two words differ, as far as the first one goes. Between two
 * Bangla words also a vowel that is written in one of them only: ডেমরা is not ডোমার. */
export function apart(a: Sound, b: Sound, bothBangla = false): number {
  const whole = a.short.length === b.short.length;
  let n = 0;
  for (let i = 0; i < a.short.length + (whole ? 1 : 0); i++) {
    const [x, y] = [a.open[i], b.open[i]];
    const silent = (x === '*' && y !== 'e') || (y === '*' && x !== 'e');
    if (x !== y && (bothBangla || !silent)) n++;
  }
  return n;
}

/** The ways a word may sound, the usual one first. Numbers have none. */
export function sounds(word: string): Sound[] {
  if (/\d/.test(word)) return [];
  let all: string[];
  if (/[\u0980-\u09ff]/.test(word)) {
    const either = (has: boolean) => (has ? [false, true] : [false]);
    all = either(word.includes('ক্ষ')).flatMap((ksh) =>
      either(word.includes('ঁ')).flatMap((nasal) =>
        either(/\u09af\u09bc(?![\u09be-\u09cc])/.test(word)).map((mute) =>
          bangla(word, ksh, nasal, !mute),
        ),
      ),
    );
  } else {
    all = [word];
    if (/ksh|x/.test(word)) all.push(word.replace(/ksh|x/g, 'kh'));
    if (word.includes('kkh')) all.push(word.replace(/kkh/g, 'ksh'));
    all = all.map((w) => apply(w, LATIN));
  }
  return [...new Set(all)].map(sound);
}

export const consonants = (short: string): number => short.replace(/[aiu]/g, '').length;

/** Two words said one after the other: Shib Char is also Shibchar. */
export function together(a: Sound, b: Sound): Sound {
  const end = a.open[a.open.length - 1]!;
  // An open vowel at the start of the second word is one in the middle now.
  const [short, open] =
    b.short[0] === 'a' ? [b.short.slice(1), `a${b.open.slice(2)}`] : [b.short, b.open];
  return {
    short: a.short + short,
    open: a.open.slice(0, -1) + (open[0] === '-' ? end : open[0]!) + open.slice(1),
  };
}

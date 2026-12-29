// Finding a district by its name as people really write it: রাজবাড়ি for রাজবাড়ী, Barisal for
// Barishal, গন্জ for গঞ্জ. Both sides are folded to the same rough spelling before they are compared.
// Used by search, the journey picker and the daily game.

export interface Named {
  slug: string;
  name: string;
  name_en: string;
}

/** Old English names and common other spellings, by slug. What fold() already joins is left out. */
export const OTHER_NAMES: Readonly<Record<string, readonly string[]>> = {
  bagerhat: ['Bagherhat'],
  bandarban: ['Bandarbon', 'Bandorban'],
  barguna: ['Borguna'],
  barishal: ['Borishal'],
  bhola: ['Vola'],
  bogura: ['Bogra', 'Bagura'],
  brahmanbaria: ['B. Baria', 'Brahmonbaria', 'Brammanbaria', 'Brahmanbariya', 'বি. বাড়িয়া'],
  chandpur: ['Chadpur'],
  chapainababganj: ['Chapai Nawabganj', 'Chapai Nababgonj', 'Nawabganj'],
  chattogram: ['Chittagong', 'Chattagram', 'Chottogram', 'Ctg', 'চট্রগ্রাম', 'চিটাগাং', 'চিটাগং'],
  chuadanga: ['Choadanga'],
  'coxs-bazar': ['Cox Bazar', 'Coxesbazar', 'কক্সেসবাজার'],
  cumilla: ['Comilla', 'Kumilla'],
  dhaka: ['Dacca'],
  feni: ['Feny'],
  gaibandha: ['Gaibanda'],
  habiganj: ['Hobiganj'],
  jashore: ['Jessore', 'Jessor', 'Joshor', 'যশোহর'],
  jhalokati: ['Jhalakathi', 'Jhalokathi', 'Jhalakati', 'Jhalkathi', 'Jhalkati'],
  jhenaidah: ['Jhenidah', 'Jhinaidah', 'Jhenaidaha', 'ঝিনাইদাহ', 'ঝিনেদা'],
  joypurhat: ['Jaipurhat', 'Jaypurhat', 'Joipurhat'],
  khagrachhari: ['Khagrachori', 'Khagrachory'],
  kishoreganj: ['Kishorganj'],
  kushtia: ['Kushtiya'],
  lakshmipur: ['Laxmipur', 'Luxmipur', 'Lakhipur', 'Lokkhipur'],
  lalmonirhat: ['Lalmanirhat'],
  moulvibazar: ['Maulvibazar', 'Moulavibazar', 'Maulavibazar', 'Moulovibazar', 'মৌলবীবাজার'],
  mymensingh: ['Mymensing', 'Maimansingh', 'Mymansingh', 'মোমেনশাহী'],
  naogaon: ['Nowgaon', 'Naugaon', 'Noagaon'],
  narail: ['Norail'],
  narayanganj: ['Narayonganj', 'Naraynganj'],
  narsingdi: ['Narsinghdi', 'Norsingdi'],
  natore: ['Nator'],
  netrakona: ['Netrokona', 'Netrakuna'],
  noakhali: ['Nohakhali'],
  panchagarh: ['Panchagar', 'Panchogarh', 'Panchgarh'],
  patuakhali: ['Potuakhali'],
  pirojpur: ['Perojpur', 'Firozpur'],
  rangamati: ['Rangamaty'],
  rangpur: ['Rongpur'],
  shariatpur: ['Shoriatpur', 'Shariyatpur'],
  sirajganj: ['Serajganj'],
  sylhet: ['Silet', 'Silhet'],
  thakurgaon: ['Takurgaon'],
};

/** Case, spaces and marks don't count. NFC gives every keyboard's ড়, ঢ়, য় and ো one form. */
const plain = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s.,'"’‘`()\-‐-―\u200b-\u200d]/g, '');

/** Letters that sound alike become one. Exported for the test: no two districts may meet here. */
export const fold = (s: string): string =>
  plain(s)
    .replace(/[\u09a1\u09a2]\u09bc/g, 'র') // ড় and ঢ়: a letter and a dot below after NFC
    .replace(/\u09af(?!\u09bc)/g, 'জ') // য, but not য়
    .replace(/[\u09bc\u0981]/g, '') // the dot, and the chandrabindu
    .replace(/ক্ষ্ম/g, 'ক্ষ')
    .replace(/ং/g, 'ঙ')
    .replace(/ঙ্?গ/g, 'ঙ') // রাংগামাটি, রাঙ্গামাটি, রাঙামাটি
    .replace(/্/g, '')
    .replace(/ী/g, 'ি')
    .replace(/ঈ/g, 'ই')
    .replace(/ূ/g, 'ু')
    .replace(/ঊ/g, 'উ')
    .replace(/[শষ]/g, 'স')
    .replace(/[ণঞ]/g, 'ন')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/sh/g, 's')
    .replace(/ph/g, 'f')
    .replace(/z/g, 'j')
    .replace(/gonj/g, 'ganj');

/** "রাজবাড়ী জেলা" and "Rajbari district" mean the district. */
const bare = (s: string) => plain(s).replace(/(.)(জেলা|district|zill?a)$/, '$1');

interface Keys {
  exact: readonly string[];
  rough: readonly string[];
  other: readonly string[];
}
const known = new WeakMap<Named, Keys>();
function keysOf(d: Named): Keys {
  let k = known.get(d);
  if (!k) {
    k = {
      exact: [plain(d.name), plain(d.name_en)],
      rough: [fold(d.name), fold(d.name_en)],
      other: (OTHER_NAMES[d.slug] ?? []).map(fold),
    };
    known.set(d, k);
  }
  return k;
}

/** Lower is better, -1 is no match: the name itself, another spelling of it, its start, inside it. */
function rank(d: Named, q: string, rough: string): number {
  const { exact, rough: same, other } = keysOf(d);
  if (exact.includes(q)) return 0;
  if (same.includes(rough) || other.includes(rough)) return 1;
  if (exact.some((n) => n.startsWith(q))) return 2;
  if ([...same, ...other].some((n) => n.startsWith(rough))) return 3;
  const at = [...exact.map((n) => n.indexOf(q)), ...same.map((n) => n.indexOf(rough))];
  if (rough.length >= 3) at.push(...other.map((n) => n.indexOf(rough)));
  const found = at.filter((i) => i >= 0);
  return found.length ? 3 + Math.min(...found) : -1;
}

/** Districts whose Bangla or English name holds the text, however it is spelt; the best first. */
export function matchDistricts<T extends Named>(districts: readonly T[], text: string): T[] {
  const q = bare(text);
  const rough = fold(q);
  if (!rough) return [];
  return districts
    .map((d) => ({ d, r: rank(d, q, rough) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.d.name.localeCompare(b.d.name, 'bn'))
    .map((x) => x.d);
}

/** How many letters to add, drop or change to get from one word to the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next.push(
        Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)),
      );
    row = next;
  }
  return row[b.length]!;
}

/** For a text that matches nothing: up to three districts with nearly that name. */
export function nearestDistricts<T extends Named>(districts: readonly T[], text: string): T[] {
  const q = fold(bare(text));
  if (q.length < 3) return [];
  const most = Math.min(3, Math.max(1, Math.floor(q.length / 3)));
  return districts
    .map((d) => {
      const { rough, other } = keysOf(d);
      return { d, r: Math.min(...[...rough, ...other].map((n) => distance(q, n))) };
    })
    .filter((x) => x.r <= most)
    .sort((a, b) => a.r - b.r || a.d.name.localeCompare(b.d.name, 'bn'))
    .slice(0, 3)
    .map((x) => x.d);
}

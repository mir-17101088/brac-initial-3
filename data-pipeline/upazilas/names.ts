// Which upazila BRAC's list means. It writes the names by hand and in English, so one place comes in
// several spellings (Ullah Para, Ullapara), under an older name, or as a city area that is no upazila.

/** Older names, and names that say the same in another way. By district, both sides in English. */
const SAME: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  '19': { 'Cumilla Sadar': 'Adarsha Sadar' },
  '41': { Kotwali: 'Jashore Sadar' },
  '79': { Zianagar: 'Indurkani' },
  '86': { 'Palong(Sadar)': 'Shariatpur Sadar' },
  '90': { 'Dakshin Sunamganj': 'Shantiganj' },
};
/** Spellings of a district that BRAC's list puts in front of the upazila: "Comilla Sadar Dakshin". */
const DISTRICT: Readonly<Record<string, string>> = {
  '06': 'barisal',
  '10': 'bogra',
  '15': 'chittagong',
  '19': 'comilla',
};

/** The list uses an older name here, which must not become the name of the place. */
export const isOlder = (district: string, said: string): boolean =>
  SAME[district]?.[said] !== undefined;
/** City areas that only sound like a police-station area elsewhere in the city. */
const OTHER: Readonly<Record<string, readonly string[]>> = { '26': ['Shahjadpur'] };

const letters = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

/** One spelling for the sounds that Bangla names are written with in English. */
export function fold(name: string): string {
  return letters(name)
    .replace(/gonj/g, 'ganj')
    .replace(/sh|ss/g, 's')
    .replace(/chh|ch/g, 'c')
    .replace(/([bdgjkpt])h/g, '$1')
    .replace(/ph/g, 'f')
    .replace(/oo|ou|o/g, 'u')
    .replace(/ee|y/g, 'i')
    .replace(/z/g, 'j')
    .replace(/w|h/g, '')
    .replace(/v/g, 'b')
    .replace(/(.)\1+/g, '$1');
}

/** Letters to change, add or leave out to turn one word into the other. */
function steps(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        row[j]! + 1,
        next[j - 1]! + 1,
        row[j - 1]! + Number(a[i - 1] !== b[j - 1]),
      );
    row = next;
  }
  return row[b.length]!;
}

export interface Named {
  id: string;
  /** As in the boundary file. */
  nameEn: string;
}
export interface District {
  id: string;
  /** English name. */
  en: string;
}

/**
 * The upazilas of `units` (all of one district) that the list means by `said`; empty when it names
 * something else. More than one when a city border cuts an upazila in two.
 */
export function meant<T extends Named>(said: string, district: District, units: readonly T[]): T[] {
  const older = SAME[district.id]?.[said];
  const own = [district.en, DISTRICT[district.id] ?? ''].map(letters).filter(Boolean);
  /** Without the district's name, unless nothing else is left ("Khulna"). */
  const bare = (s: string) => own.reduce((x, d) => x.replace(d, '') || x, letters(s));
  const want = bare(older ?? said);
  // The district's own name says nothing about where in it.
  if (!want || own.some((d) => fold(d) === fold(want))) return [];
  if (OTHER[district.id]?.includes(said)) return [];
  const w = fold(want);
  let least = Infinity;
  let best: T[] = [];
  for (const u of units) {
    const have = bare(u.nameEn);
    const h = fold(have);
    const longer = Math.max(w.length, h.length);
    const sadar = (s: string) => /sadar|sador/.test(s);
    // "Sadar" is a word of its own: Rangpur Sadar is no spelling of anything else.
    if (sadar(want) !== sadar(have)) continue;
    const inside = Math.min(w.length, h.length) >= 5 && (w.startsWith(h) || h.startsWith(w));
    const far = w === h ? 0 : inside ? 0.5 : steps(w, h);
    const allowed = longer < 5 ? 0 : longer < 8 ? 1 : 2;
    if (far > allowed && !inside) continue;
    if (far < least) [least, best] = [far, []];
    if (far === least) best.push(u);
  }
  return best;
}

/**
 * Better spellings of names that were mined from the addresses in BRAC's branch map (admin-master):
 * typing slips, and names that our own table of areas already spells right. BRAC reads them in the report.
 */
export const BETTER: Readonly<Record<string, string>> = {
  '10420043': 'কাঁঠালিয়া',
  '20030089': 'রোয়াংছড়ি',
  '20300025': 'দাগনভূঞা',
  '30262510': 'দক্ষিণখান',
  '30262590': 'তেজগাঁও',
  '30262592': 'তেজগাঁও শিল্পাঞ্চল',
  '30333345': 'কোনাবাড়ী',
  '30480054': 'কুলিয়ারচর',
  '30930019': 'ভূঞাপুর',
  '40440014': 'হরিণাকুণ্ডু',
  '45720074': 'নেত্রকোনা সদর',
  '50100033': 'দুপচাঁচিয়া',
  '50640028': 'ধামইরহাট',
  '50760019': 'ভাঙ্গুড়া',
  '55270021': 'বোচাগঞ্জ',
  '55270030': 'চিরিরবন্দর',
  '55490079': 'রৌমারী',
  '55730045': 'কিশোরগঞ্জ',
  '55770090': 'তেঁতুলিয়া',
  '55940082': 'পীরগঞ্জ',
  '60580035': 'জুড়ী',
  '60910094': 'জকিগঞ্জ',
};

/** Proposals for the report only. Written by hand, not checked by BRAC, never shown in the app. */
export const SUGGESTED: Readonly<Record<string, string>> = {
  '10790090': 'ইন্দুরকানী',
  '20151602': 'আকবর শাহ',
  '20151616': 'চকবাজার',
  '20151677': 'সদরঘাট',
  '20220032': 'ঈদগাঁও',
  '20460061': 'লক্ষ্মীছড়ি',
  '20840047': 'জুরাছড়ি',
  '30262033': 'কলাবাগান',
  '30262073': 'শাহজাহানপুর',
  '30262506': 'বিমানবন্দর',
  '40473348': 'খানজাহান আলী',
  '50816638': 'কাশিয়াডাঙ্গা',
  '50816690': 'শাহ মখদুম',
  '60915005': 'এয়ারপোর্ট',
  '60915048': 'জালালাবাদ',
  '60915055': 'কোতোয়ালী',
  '60915057': 'মোগলাবাজার',
  '60915068': 'শাহপরান',
};

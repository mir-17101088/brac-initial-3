// Which upazila names a game may use. The official list has city thanas among the upazilas of the eight
// metropolitan districts, the same name in several districts, and a few misspelled names: a question
// with one of those would have no answer, or a wrong one.

/** The real upazilas of the metropolitan districts; everything else listed there is a city thana. */
const METROPOLITAN: Readonly<Record<string, string>> = {
  '06': 'বাবুগঞ্জ বাকেরগঞ্জ বানারীপাড়া হিজলা মেহেন্দীগঞ্জ মুলাদী উজিরপুর',
  '15': 'আনোয়ারা বোয়ালখালী চন্দনাইশ হাটহাজারী কর্ণফুলী মিরসরাই পটিয়া রাউজান সাতকানিয়া সীতাকুণ্ড',
  '26': 'ধামরাই দোহার কেরানীগঞ্জ সাভার',
  '33': 'কালিয়াকৈর কাপাসিয়া',
  '47': 'বটিয়াঘাটা দাকোপ ডুমুরিয়া দিঘলিয়া কয়রা পাইকগাছা ফুলতলা তেরখাদা',
  '81': 'বাঘা বাগমারা চারঘাট গোদাগাড়ী মোহনপুর পবা পুঠিয়া তানোর',
  '85': 'বদরগঞ্জ গঙ্গাচড়া কাউনিয়া মিঠাপুকুর পীরগাছা তারাগঞ্জ',
  '91': 'বালাগঞ্জ বিয়ানীবাজার বিশ্বনাথ ফেঞ্চুগঞ্জ গোলাপগঞ্জ গোয়াইনঘাট জৈন্তাপুর কানাইঘাট ওসমানীনগর',
};
/** Misspelled in the official list (read through by hand, 29 December 2026), or also an everyday word. */
const SKIP =
  'ভাঁঙ্গুড়া বোঁচাগন্জ তেতুঁলিয়া কুরিয়ারচর রেয়াংছড়ি ধামুরহাট চিড়িরবন্দর জুরি দাগনভুইয়া ভুয়াপুর দুপচাচিয়া কাঠালিয়া টংগিবাড়ি কিশোরীগঞ্জ বন্দর';

/** One spelling for names that differ only in a long or short vowel, or in ন and ণ. */
export const plainName = (s: string): string =>
  s
    .normalize('NFC')
    .replace(/\s+/g, '')
    .replace(/ী/g, 'ি')
    .replace(/ূ/g, 'ু')
    .replace(/ণ/g, 'ন')
    .replace(/ন্জ/g, 'ঞ্জ');
const set = (names: string): Set<string> => new Set(names.split(' ').map(plainName));
const skip = set(SKIP);

interface Row {
  district_id: string;
  name: { bn: string | null };
}
interface Place {
  id: string;
  name: string;
}

/** By district: names that belong to one upazila in the whole country, and give no district away. */
export function playableUpazilas(
  rows: readonly Row[],
  districts: readonly Place[],
): Map<string, string[]> {
  const homes = new Map<string, Set<string>>();
  rows.forEach((r) => {
    if (!r.name.bn) return;
    const key = plainName(r.name.bn);
    homes.set(key, (homes.get(key) ?? new Set()).add(r.district_id));
  });
  const names = districts.map((d) => plainName(d.name));
  const out = new Map<string, string[]>(districts.map((d) => [d.id, []]));
  rows.forEach((r) => {
    const name = r.name.bn?.normalize('NFC').trim();
    const mine = out.get(r.district_id);
    if (!name || !mine || mine.includes(name)) return;
    const key = plainName(name);
    const only = METROPOLITAN[r.district_id];
    if (homes.get(key)!.size > 1 || skip.has(key) || key.includes('সদর')) return;
    if (only && !set(only).has(key)) return;
    if (names.some((n) => key.includes(n))) return;
    mine.push(name);
  });
  return out;
}

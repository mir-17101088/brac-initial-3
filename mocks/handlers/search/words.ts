// Words of a search that are not names. Each list is written as people type, both scripts.

/** Words and numbers in one form for every keyboard: small letters, Bangla digits as digits, 08 as 8,
 * Cox's as Coxs. Letters and digits are cut apart: Mirpur-10, Mirpur10. */
export const wordsOf = (text: string): string[] =>
  (
    text
      .normalize('NFC')
      .toLowerCase()
      .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
      .replace(/[\u200b-\u200d'’‘`]/g, '')
      .match(/\d+|[\p{L}\p{M}]+/gu) ?? []
  ).map((w) => w.replace(/^0+(?=\d)/, ''));

const list = (s: string): readonly string[] => s.normalize('NFC').split(/\s+/).filter(Boolean);

/** They tell no centre from another. They are no filter, unless nothing else was typed; of two that
 * fit alike the one that has them comes first. */
export const EMPTY: ReadonlySet<string> = new Set(
  list(`brac ব্র্যাক ব্রাক branch শাখা shakha centre center কেন্দ্র সেন্টার district zila zilla জেলা
    upazila upazilla উপজেলা thana থানা`),
);

/** No filter either, but whoever writes it wants a real office first. */
export const OFFICE: ReadonlySet<string> = new Set(list('office offices অফিস কার্যালয়'));

/** Parts of hundreds of names. They count together with another word, never alone, when a search
 * finds nothing and the nearest are looked for. */
export const COMMON: ReadonlySet<string> = new Set(
  list(`sadar sador সদর bazar bazaar bajar বাজার hat হাট ghat ঘাট gate গেট para পাড়া nagar নগর
    char চর road রোড more মোড় model মডেল north south উত্তর দক্ষিণ`),
);

/** What people hang on a place in Bangla: ঢাকার, সাভারের, বগুড়ায়, রাজবাড়ীতে. */
export const ENDINGS = list('য়ের ের তে য় র ে');

/** Bangla that stands for an English word of the list and doesn't sound like its letters. */
export const SPELT: Readonly<Record<string, string>> = {
  ইপিজেড: 'epz',
  ডিওএইচএস: 'dohs',
  হেড: 'head',
  প্রধান: 'head',
};

/** Everyday words for a kind of centre. The key is ServicePoint.type, or ServicePoint.kind where the
 * type holds several kinds. The names of type and kind themselves count without standing here. */
export const KIND_WORDS: Readonly<Record<string, readonly string[]>> = {
  mf: list('ঋণ ক্ষুদ্রঋণ লোন কিস্তি সঞ্চয় মাইক্রোফিন্যান্স loan credit savings'),
  ro: list('আঞ্চলিক রিজিয়নাল ডিভিশনাল'),
  csp: list('csp সিএসপি সেবা'),
  bank: list('ব্যাংক ব্যাঙ্ক bank'),
  health: list('স্বাস্থ্য হাসপাতাল ক্লিনিক চিকিৎসা ডাক্তার health hospital clinic doctor'),
  'TB Diagnostic Centre': list('টিবি যক্ষ্মা যক্ষা'),
  edu: list('শিক্ষা education'),
  'BRAC Kumon Centre': list('কুমন কুমোন'),
  'BRAC Academy School': list('স্কুল বিদ্যালয় একাডেমি একাডেমী'),
  'BRAC University': list('বিশ্ববিদ্যালয় ইউনিভার্সিটি ভার্সিটি'),
  legal: list('আইন উকিল law lawyer'),
  mig: list('অভিবাসন অভিবাসী প্রবাসী বিদেশ migration migrant'),
  aarong: list('আড়ং aarong arong'),
  blc: list('blc প্রশিক্ষণ ট্রেনিং লার্নিং'),
  aaf: list('কারুশিল্প'),
  driving: list('ড্রাইভিং গাড়ি চালনা চালক driving driver'),
  nursery: list('নার্সারি চারা গাছ nursery plant'),
  'BRAC Adaptation Clinic': list('অভিযোজন জলবায়ু ক্লিনিক climate'),
  'BRAC Career Hub': list('ক্যারিয়ার চাকরি job'),
  'Fish Hatchery': list('মাছ মৎস্য হ্যাচারি fisheries'),
  'Agriculture Centre': list('কৃষি'),
  'Seed Processing Centre': list('বীজ'),
  'Tea Estate': list('চা চা-বাগান'),
};

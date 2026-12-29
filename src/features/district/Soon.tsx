// What BRAC has not sent yet for one part of the page: all of it in one short line-up, so that a
// section never disappears and the gaps never fill the page.
import type { AtlasDistrict } from '../../api/index.ts';
import { href } from '../../lib/paths/index.ts';
import { Button } from '../../ui/kit/Button.tsx';
import styles from './District.module.css';

/** The sections of BRAC's workbook that can be missing, with what each of them will hold. */
const SECTIONS = {
  intro: ['জেলার পরিচিতি', 'ইতিহাস, ফসল, জেলার ওয়েবসাইট'],
  picture: ['ছবি ও ভিডিও', 'জেলার বড় ছবি আর ছোট ভিডিও'],
  video: ['ভিডিও', 'জেলা নিয়ে ছোট ভিডিও'],
  glance: ['একনজরে ব্র্যাক', 'কত কর্মী, কত মানুষের পাশে, নারী-পুরুষের হার'],
  programmes: ['কর্মসূচি', 'কোন কর্মসূচি কী করছে'],
  reports: ['প্রতিবেদন', 'বছরের কাজের পিডিএফ'],
  award: ['সেরা কর্মী', 'পুরস্কার পাওয়া সহকর্মীদের কথা'],
  risk: ['দুর্যোগের ঝুঁকি', 'কোন দুর্যোগ, কোন সময়ে, কোথায় বেশি'],
  institutions: ['গুরুত্বপূর্ণ প্রতিষ্ঠান', 'কলেজ, বিশ্ববিদ্যালয়, পরিচিত প্রতিষ্ঠান'],
  initiatives: ['সরকারি উদ্যোগ', 'এ জেলার আলাদা উদ্যোগ ও দপ্তর'],
  ngos: ['অন্যান্য এনজিও', 'কারা কাজ করে, কোথায়'],
  contacts: ['জরুরি নম্বর', 'হাসপাতাল, থানা, ফায়ার সার্ভিস'],
  stay: ['থাকার জায়গা', 'কোথায় ওঠা যায়, কার সঙ্গে কথা বলতে হয়'],
  places: ['দেখার জায়গা ও খাবার', 'ছবি, ঠিকানা, কোথায় কী খাবেন'],
} as const;
export type Section = keyof typeof SECTIONS;

/** `missing` may hold `false` for what is there: `[!g.award && 'award']`. */
export function Soon({ d, missing }: { d: AtlasDistrict; missing: readonly (Section | false)[] }) {
  const ids = missing.filter((x): x is Section => !!x);
  if (!ids.length) return null;
  return (
    <section aria-labelledby="soon">
      <h3 id="soon">তথ্য আসছে</h3>
      <ul className={styles.soon}>
        {ids.map((id) => (
          <li key={id}>
            <b>{SECTIONS[id][0]}</b>
            {SECTIONS[id][1]}
          </li>
        ))}
      </ul>
      <Button
        kind="text"
        to={href.contribute(d.slug)}
        state={{ section: ids.length === 1 ? ids[0] : undefined }}
      >
        জানেন? লিখুন
      </Button>
    </section>
  );
}

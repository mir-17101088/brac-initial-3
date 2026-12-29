// Step 1: the admin master. Divisions, districts and upazilas with the ids of the Bureau of
// Statistics, stable slugs, English names from upazila.json, and Bangla names mined from the
// addresses in BRAC's map file (never guessed).
//
//   node data-pipeline/admin-master/build.ts
import path from 'node:path';
import { isMain } from '../lib/cli.ts';
import { writeJson, writeText } from '../lib/io.ts';
import { OUT, REPORTS_DIR } from '../lib/paths.ts';
import { looseKey, slugify } from '../lib/text.ts';
import { loadUpazilas, type UpazilaUnit } from '../lib/upazilas.ts';
import { loadBranches, type Branch } from './branches.ts';
import {
  decide,
  extractLabelled,
  type DecideOptions,
  type MinedName,
  type Vote,
} from './mine-bangla.ts';

export interface LName {
  bn: string | null;
  en: string;
}

export interface BnProvenance {
  /** mined = from the addresses; derived = from another mined name (divisions); needs_brac = unknown. */
  status: 'mined' | 'derived' | 'needs_brac';
  reason: MinedName['reason'];
  votes: Vote[];
}

export interface AdminDivision {
  id: string;
  name: LName;
  bn_source: BnProvenance;
  order: number;
}

export interface AdminDistrict {
  id: string;
  slug: string;
  name: LName;
  bn_source: BnProvenance;
  division_id: string;
  order: number;
  upazila_count: number;
}

export interface AdminUpazila {
  id: string;
  slug: string;
  name: LName;
  bn_source: BnProvenance;
  district_id: string;
  order: number;
}

export interface AdminMaster {
  divisions: AdminDivision[];
  districts: AdminDistrict[];
  upazilas: AdminUpazila[];
}

// ---- Slugs ------------------------------------------------------------------------------

/**
 * Upazila slugs are unique across the country:
 * - a name used in one district only: "baliakandi";
 * - a name used in several districts (13 names, e.g. Kaliganj ×4): "kaliganj-gazipur";
 * - a name used twice inside one district (13 names, the city-corporation splits such as
 *   Dhanmondi, Bandar, Rangpur Sadar): the unit's last four GeoCode digits are added,
 *   "dhanmondi-2016" / "dhanmondi-2516". GeoCodes are stable, so the slugs are too.
 */
export function upazilaSlugs(
  units: Pick<UpazilaUnit, 'id' | 'nameEn' | 'districtEn'>[],
): Map<string, string> {
  const byName = new Map<string, typeof units>();
  for (const u of units) {
    const k = slugify(u.nameEn);
    byName.set(k, [...(byName.get(k) ?? []), u]);
  }
  const out = new Map<string, string>();
  for (const [base, group] of byName) {
    const districts = new Set(group.map((u) => u.districtEn));
    for (const u of group) {
      let slug = base;
      if (districts.size > 1) slug += `-${slugify(u.districtEn)}`;
      const sameDistrict = group.filter((g) => g.districtEn === u.districtEn);
      if (sameDistrict.length > 1) slug += `-${u.id.slice(4)}`;
      out.set(u.id, slug);
    }
  }
  const all = [...out.values()];
  if (new Set(all).size !== all.length) throw new Error('upazila slugs are not unique');
  return out;
}

// ---- Build ------------------------------------------------------------------------------

export interface MineInput {
  branches: Branch[];
  units: UpazilaUnit[];
}

function mine(
  units: string[],
  branches: Branch[],
  keyOf: (o: Branch) => string,
  enOf: (id: string) => string,
  labels: ('thana' | 'upazila' | 'district')[],
  optsOf: (id: string) => DecideOptions = () => ({}),
): Map<string, MinedName> {
  const byUnit = new Map<string, Branch[]>();
  for (const o of branches) byUnit.set(keyOf(o), [...(byUnit.get(keyOf(o)) ?? []), o]);
  const out = new Map<string, MinedName>();
  for (const id of units) {
    const os = byUnit.get(id) ?? [];
    const values = os.flatMap((o) =>
      labels.flatMap((l) => extractLabelled(o.addressBn, l, o.addressTruncated)),
    );
    out.set(id, decide(enOf(id), values, os.length, optsOf(id)));
  }
  return out;
}

/** Two units of one district must not share a mined Bangla name unless their English names match too. */
function dropDuplicates(units: UpazilaUnit[], mined: Map<string, MinedName>): void {
  const byDistrict = new Map<string, UpazilaUnit[]>();
  for (const u of units) byDistrict.set(u.districtId, [...(byDistrict.get(u.districtId) ?? []), u]);
  for (const group of byDistrict.values()) {
    const byBn = new Map<string, UpazilaUnit[]>();
    for (const u of group) {
      const bn = mined.get(u.id)?.bn;
      if (bn) byBn.set(bn, [...(byBn.get(bn) ?? []), u]);
    }
    for (const [, same] of byBn) {
      if (same.length < 2 || new Set(same.map((u) => u.nameEn)).size === 1) continue;
      // Keep the unit with the most votes for the name; the others go to BRAC.
      const score = (u: UpazilaUnit): number => {
        const m = mined.get(u.id);
        return m?.votes.find((v) => v.value === m.bn)?.votes ?? 0;
      };
      const sorted = [...same].sort((a, b) => score(b) - score(a));
      for (const u of sorted.slice(1)) {
        const m = mined.get(u.id);
        if (m) mined.set(u.id, { ...m, bn: null, reason: 'duplicate' });
      }
    }
  }
}

function provenance(m: MinedName): BnProvenance {
  return { status: m.bn ? 'mined' : 'needs_brac', reason: m.reason, votes: m.votes.slice(0, 5) };
}

export function buildAdminMaster({ branches, units }: MineInput): AdminMaster {
  const sorted = [...units].sort((a, b) => a.id.localeCompare(b.id));
  const slugs = upazilaSlugs(sorted);

  // District names first: জেলা labels vote for the polygon district.
  const districtIds = [...new Set(sorted.map((u) => u.districtId))].sort();
  const districtEn = new Map(sorted.map((u) => [u.districtId, u.districtEn]));
  const dMined = mine(
    districtIds,
    branches,
    (o) => o.districtId,
    (id) => districtEn.get(id) ?? '',
    ['district'],
  );

  // Upazila names: থানা and উপজেলা labels vote for the polygon the branch sits in. BRAC
  // sometimes writes the district first ("কুমিল্লা আদর্শ সদর"), so that prefix is allowed.
  const unitById = new Map(sorted.map((u) => [u.id, u]));
  const upMined = mine(
    sorted.map((u) => u.id),
    branches,
    (o) => o.upazilaId,
    (id) => unitById.get(id)?.nameEn ?? '',
    ['thana', 'upazila'],
    (id) => {
      const bn = dMined.get(unitById.get(id)?.districtId ?? '')?.bn;
      return { prefixes: bn ? [bn] : [] };
    },
  );
  dropDuplicates(sorted, upMined);

  const upazilas: AdminUpazila[] = [];
  const orderInDistrict = new Map<string, number>();
  for (const u of sorted) {
    const m = upMined.get(u.id) as MinedName;
    const order = (orderInDistrict.get(u.districtId) ?? 0) + 1;
    orderInDistrict.set(u.districtId, order);
    upazilas.push({
      id: u.id,
      slug: slugs.get(u.id) as string,
      name: { bn: m.bn, en: u.nameEn },
      bn_source: provenance(m),
      district_id: u.districtId,
      order,
    });
  }

  const districts: AdminDistrict[] = [];
  const orderInDivision = new Map<string, number>();
  for (const id of districtIds) {
    const us = sorted.filter((u) => u.districtId === id);
    const first = us[0] as UpazilaUnit;
    const m = dMined.get(id) as MinedName;
    const order = (orderInDivision.get(first.divisionId) ?? 0) + 1;
    orderInDivision.set(first.divisionId, order);
    districts.push({
      id,
      slug: slugify(first.districtEn),
      name: { bn: m.bn, en: first.districtEn },
      bn_source: provenance(m),
      division_id: first.divisionId,
      order,
      upazila_count: us.length,
    });
  }

  const divisionIds = [...new Set(sorted.map((u) => u.divisionId))].sort();
  const divisions: AdminDivision[] = divisionIds.map((id, i) => {
    const en = (sorted.find((u) => u.divisionId === id) as UpazilaUnit).divisionEn;
    // Every division is named after its head district, so its Bangla name is that
    // district's mined name (derived, not translated).
    const head = districts.find((d) => looseKey(d.name.en) === looseKey(en));
    const bn = head?.name.bn ?? null;
    return {
      id,
      name: { bn, en },
      bn_source: {
        status: bn ? 'derived' : 'needs_brac',
        reason: bn ? null : 'no_label',
        votes: [],
      },
      order: i + 1,
    };
  });

  return { divisions, districts, upazilas };
}

function bnNamesReport(master: AdminMaster): string {
  const lines: string[] = [
    '# Bangla names of districts and upazilas, mined from addresses',
    '',
    'Generated by `data-pipeline/admin-master/build.ts`. Each branch votes, through its "থানা"',
    'and "উপজেলা" (upazilas) or "জেলা" (districts) address labels, for the polygon its point',
    'falls in. A name is accepted only with a clear majority whose first letter agrees with',
    'the English name; the rest are **needs BRAC** and are never guessed. Divisions take the',
    'Bangla name of their head district. BRAC should check the spellings: its own addresses',
    'mix variants (the vote columns show them). `reports/upazilas.md` says which of the missing',
    'names were found since in the list of centres.',
    '',
  ];
  const needs = master.upazilas.filter((u) => u.name.bn === null);
  lines.push(
    `Upazilas: ${master.upazilas.length - needs.length} of ${master.upazilas.length} mined, ${needs.length} need BRAC. ` +
      `Districts: ${master.districts.filter((d) => d.name.bn).length} of ${master.districts.length} mined.`,
    '',
    '## Upazilas that need a Bangla name from BRAC',
    '',
    '| GeoCode | District | Upazila (en) | Why | Votes seen |',
    '| --- | --- | --- | --- | --- |',
  );
  const dName = new Map(master.districts.map((d) => [d.id, d.name.en]));
  const reasonText: Record<string, string> = {
    no_branches: 'no branch inside',
    no_label: 'no usable থানা/উপজেলা label',
    split_vote: 'votes split',
    single_vote_contested: 'one vote, contested',
    initials: 'labels name another place',
    qualifier: 'English has Sadar/Uttar/…, no Bangla form with it',
    spelling_tie: 'spellings tie',
    duplicate: 'name already taken by a neighbour unit',
  };
  for (const u of needs) {
    const votes = u.bn_source.votes.map((v) => `${v.value} (${v.votes})`).join(', ') || '—';
    lines.push(
      `| ${u.id} | ${dName.get(u.district_id) ?? ''} | ${u.name.en} | ${reasonText[u.bn_source.reason ?? ''] ?? ''} | ${votes} |`,
    );
  }
  lines.push(
    '',
    '## Accepted names with competing spellings',
    '',
    '| GeoCode | Upazila (en) | Accepted | Other spellings (votes) |',
    '| --- | --- | --- | --- |',
  );
  for (const u of master.upazilas) {
    if (!u.name.bn) continue;
    const others = u.bn_source.votes.filter((v) => v.value !== u.name.bn);
    if (others.length === 0) continue;
    lines.push(
      `| ${u.id} | ${u.name.en} | ${u.name.bn} | ${others.map((v) => `${v.value} (${v.votes})`).join(', ')} |`,
    );
  }
  lines.push(
    '',
    '## Districts',
    '',
    '| Id | District (en) | Bangla | Votes |',
    '| --- | --- | --- | --- |',
  );
  for (const d of master.districts) {
    lines.push(
      `| ${d.id} | ${d.name.en} | ${d.name.bn ?? '**needs BRAC**'} | ${d.bn_source.votes.map((v) => `${v.value} (${v.votes})`).join(', ')} |`,
    );
  }
  return lines.join('\n');
}

export function main(): AdminMaster {
  const units = loadUpazilas();
  const master = buildAdminMaster({ branches: loadBranches(units), units });
  const bytes = writeJson(OUT.adminMaster, master, true);
  writeText(path.join(REPORTS_DIR, 'bangla-names.md'), bnNamesReport(master));
  const mined = master.upazilas.filter((u) => u.name.bn).length;
  console.log(
    `admin-master: ${master.divisions.length} divisions, ${master.districts.length} districts, ` +
      `${master.upazilas.length} upazilas (${mined} Bangla names mined, ${master.upazilas.length - mined} need BRAC); ${(bytes / 1024).toFixed(0)} KB`,
  );
  return master;
}

if (isMain(import.meta.url)) main();

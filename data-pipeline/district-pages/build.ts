// What a district's page can say before BRAC has sent its text: distance from Dhaka, great rivers,
// railway and border, measured on our maps for the clue game (game/places.ts), and the sourced facts of
// content/district-facts.json. One small file per district, so that a phone loads only the one it shows.
//
//   node data-pipeline/district-pages/build.ts      writes public/places/<district id>.json
import path from 'node:path';
import { directionOf, readJson, readPlaces, RIVERS } from '../game/places.ts';
import { isMain } from '../lib/cli.ts';
import { gzipBytes, kb, writeText } from '../lib/io.ts';
import { ROOT } from '../lib/paths.ts';
import type { Place, PlaceFact } from '../../src/api/static.ts';

interface Fact {
  district_id: string;
  bn: string;
  kind: string;
  source_title: string;
  source_url: string;
  confidence: string;
}
/** The part of the page a fact belongs to. */
const PART: Readonly<Record<string, PlaceFact['part']>> = {
  person: 'people',
  history: 'people',
  culture: 'people',
  economy: 'work',
  heritage: 'see',
  nature: 'see',
  product: 'see',
};
/** The source as a reader knows it; the link leads to the page itself. */
const SOURCE: readonly (readonly [string, string])[] = [
  ['Banglapedia', 'বাংলাপিডিয়া'],
  ['Department of Archaeology', 'প্রত্নতত্ত্ব অধিদপ্তর'],
  ['DPDT', 'জিআই নিবন্ধন, ডিপিডিটি'],
  ['Forest Department', 'বন অধিদপ্তর'],
  ['FAO', 'এফএও'],
];
/** "ঢাকা থেকে … দিকে": the eight directions of places.ts, in its order. */
const SIDE = [
  'উত্তরে',
  'উত্তর-পূর্বে',
  'পূর্বে',
  'দক্ষিণ-পূর্বে',
  'দক্ষিণে',
  'দক্ষিণ-পশ্চিমে',
  'পশ্চিমে',
  'উত্তর-পশ্চিমে',
];

export function buildPlaces(): Map<string, Place> {
  const facts = readJson<Fact[]>('content/district-facts.json');
  return new Map(
    readPlaces().map((p) => {
      const place: Place = {
        rivers: p.rivers.map((r) => RIVERS[r]),
        rail: p.rail === null ? null : p.rail > 0,
        border: p.border > 0,
        dhaka: p.fromDhaka && {
          km: Math.round(p.fromDhaka.km / 10) * 10,
          side: SIDE[directionOf(p.fromDhaka.bearing).i]!,
        },
        facts: facts
          // `medium` rests on one weaker source: not before somebody has checked it.
          .filter((f) => f.district_id === p.id && f.confidence === 'high')
          .map((f) => {
            const source = SOURCE.find(([title]) => f.source_title.startsWith(title));
            const part = PART[f.kind];
            if (!source || !part) throw new Error(`${p.slug}: ${f.source_title}, ${f.kind}`);
            return { part, text: f.bn, source: source[1], url: f.source_url };
          }),
      };
      return [p.id, place];
    }),
  );
}

export function main(): void {
  let most = 0;
  const places = buildPlaces();
  places.forEach((place, id) => {
    const text = JSON.stringify(place);
    most = Math.max(most, gzipBytes(text));
    writeText(path.join(ROOT, 'public', 'places', `${id}.json`), text);
  });
  console.log(`  ${places.size} files, the largest ${kb(most)} gzipped`);
}

if (isMain(import.meta.url)) main();

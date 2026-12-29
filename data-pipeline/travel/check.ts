// Prints sample journeys from the built network, to compare with known distances.
// Run: node data-pipeline/travel/check.ts
import { readFileSync } from 'node:fs';
import {
  isPlan,
  planTrip,
  readNetwork,
  type Mode,
  type TravelFile,
} from '../../src/lib/travel/index.ts';

const net = readNetwork(JSON.parse(readFileSync('public/geo/travel.json', 'utf8')) as TravelFile);
const { districts } = JSON.parse(readFileSync('mocks/fixtures/admin-areas.json', 'utf8')) as {
  districts: { id: string; name: { bn: string; en: string } }[];
};
const id = (en: string) => districts.find((d) => d.name.en === en)!.id;
const at = (en: string) => ({ x: net.towns[id(en)]![0], y: net.towns[id(en)]![1], town: id(en) });
const pairs: [string, string][] = [
  ['Tangail', 'Dhaka'],
  ['Tangail', 'Sylhet'],
  ['Sylhet', "Cox's Bazar"],
  ['Chattogram', 'Cumilla'],
  ['Dhaka', 'Rajbari'],
  ['Dhaka', 'Barishal'],
  ['Dhaka', 'Bhola'],
  ['Dhaka', 'Patuakhali'],
  ['Khulna', 'Rangpur'],
  ['Dhaka', 'Barguna'],
  ['Rajshahi', 'Chattogram'],
  ['Dhaka', 'Bandarban'],
];
for (const [a, b] of pairs)
  for (const mode of ['road', 'rail', 'river'] as Mode[]) {
    const t = performance.now();
    const p = planTrip(net, mode, at(a), at(b));
    const ms = (performance.now() - t).toFixed(0);
    console.log(
      `${a} to ${b}`.padEnd(26),
      mode.padEnd(5),
      isPlan(p)
        ? `${Math.round(p.km)} km, ${p.hours.join('-')} h, ${p.legs.map((l) => `${l.kind} ${Math.round(l.km)}${l.from ? ` (${l.from} > ${l.to})` : ''}${l.name ? ` (${l.name})` : ''}`).join(' + ')}${p.change ? ' [change of gauge]' : ''}`
        : `none: ${p.none}`,
      `${ms} ms`,
    );
  }
const main = districts
  .filter((d) => d.name.en !== 'Dhaka')
  .map((d) => ({ d: d.name.en, p: planTrip(net, 'road', at('Dhaka'), at(d.name.en)) }));
console.log(
  'no road from Dhaka:',
  main.filter((m) => !isPlan(m.p)).map((m) => m.d),
);
const crow = (en: string) => Math.hypot(at(en).x - at('Dhaka').x, at(en).y - at('Dhaka').y) * 0.489;
console.log(
  'road over 1.75 times the straight line:',
  main
    .filter((m) => isPlan(m.p) && m.p.km > 1.75 * crow(m.d))
    .map((m) => `${m.d} ${isPlan(m.p) ? Math.round(m.p.km) : ''}/${Math.round(crow(m.d))}`)
    .join(', '),
);
const rail = districts.map((d) => ({
  d: d.name.en,
  s: net.stations
    .map((s) => Math.hypot(s.x - at(d.name.en).x, s.y - at(d.name.en).y) * 0.489)
    .sort((x, y) => x - y)[0]!,
}));
console.log(
  'nearest station over 15 km:',
  rail
    .filter((r) => r.s > 15)
    .map((r) => `${r.d} ${Math.round(r.s)}`)
    .join(', '),
);

// Plans every trip the app can offer between district towns, and every exact centre to its own
// district town, and lists what looks wrong. Results are written up in docs/ROUTE-AUDIT.md.
// Run: node data-pipeline/travel/audit.ts [travel.json]     (about half a minute)
import { readFileSync } from 'node:fs';
import {
  isPlan,
  KM_PER_UNIT,
  planTrip,
  readNetwork,
  type Mode,
  type Place,
  type Plan,
  type TravelFile,
} from '../../src/lib/travel/index.ts';
import { PUBLISHED } from './published.ts';

const json = (f: string) => JSON.parse(readFileSync(f, 'utf8')) as unknown;
const net = readNetwork(json(process.argv[2] ?? 'public/geo/travel.json') as TravelFile);
const { districts } = json('mocks/fixtures/atlas/atlas.json') as {
  districts: { id: string; name_en: string }[];
};
const centres = (
  json('mocks/fixtures/atlas/service-points.json') as {
    id: number;
    name: string;
    district_id: string;
    upazila: string;
    position: string;
    x: number;
    y: number;
  }[]
).filter((p) => p.position === 'exact');
const name = new Map(districts.map((d) => [d.id, d.name_en]));
const town = (id: string): Place => ({ x: net.towns[id]![0], y: net.towns[id]![1], town: id });
const crow = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y) * KM_PER_UNIT;
const n0 = (v: number) => v.toFixed(0);

/** Faults that no real trip can have: ends off the place, breaks in the line, km that don't fit it. */
function faults(p: Plan, a: Place, b: Place): string[] {
  const l = p.line;
  const out: string[] = [];
  const ends = [
    Math.hypot(l[0]! - a.x, l[1]! - a.y),
    Math.hypot(l[l.length - 2]! - b.x, l[l.length - 1]! - b.y),
  ].map((d) => d * KM_PER_UNIT);
  if (Math.max(...ends) > 0.3) out.push(`ends ${ends.map((e) => e.toFixed(1)).join(' / ')} km off`);
  for (let i = 1; i < p.legs.length; i++) {
    const u = p.legs[i - 1]!.line;
    const v = p.legs[i]!.line;
    const gap = Math.hypot(u[u.length - 2]! - v[0]!, u[u.length - 1]! - v[1]!) * KM_PER_UNIT;
    if (gap > 1) out.push(`break of ${gap.toFixed(1)} km before ${p.legs[i]!.kind}`);
  }
  let drawn = 0;
  for (let i = 2; i < l.length; i += 2)
    drawn += Math.hypot(l[i]! - l[i - 2]!, l[i + 1]! - l[i - 1]!) * KM_PER_UNIT;
  if (Math.abs(drawn - p.km) > 6 + 0.12 * p.km) out.push(`line ${n0(drawn)} km, said ${n0(p.km)}`);
  const speed = p.km / ((p.hours[0] + p.hours[1]) / 2);
  if (p.km > 60 && (speed < 12 || speed > 60)) out.push(`speed ${n0(speed)} km/h`);
  return out;
}

const started = performance.now();
let slowest = 0;
for (const mode of ['road', 'rail', 'river'] as Mode[]) {
  const none: Record<string, number> = {};
  const wrong: string[] = [];
  const far: { r: number; t: string }[] = [];
  const turned: string[] = [];
  let ok = 0;
  districts.forEach((A, i) =>
    districts.slice(i + 1).forEach((B) => {
      const [a, b] = [town(A.id), town(B.id)];
      const t = performance.now();
      const p = planTrip(net, mode, a, b);
      slowest = Math.max(slowest, performance.now() - t);
      const back = planTrip(net, mode, b, a);
      const label = `${A.name_en}-${B.name_en}`;
      if (isPlan(p) !== isPlan(back)) turned.push(`${label}: only one way`);
      if (!isPlan(p)) {
        none[p.none] = (none[p.none] ?? 0) + 1;
        return;
      }
      ok++;
      if (isPlan(back) && Math.abs(back.km - p.km) > 2)
        turned.push(`${label}: ${n0(p.km)} there, ${n0(back.km)} back`);
      faults(p, a, b).forEach((f) => wrong.push(`${label}: ${f}`));
      const via = p.legs.filter((l) => l.kind === 'ferry').map((l) => l.name);
      far.push({
        r: p.km / crow(a, b),
        t: `${label} ${n0(p.km)}/${n0(crow(a, b))}${via.length ? ` [${via.join()}]` : ''}`,
      });
    }),
  );
  console.log(`\n${mode}: ${ok} trips, none:`, JSON.stringify(none));
  console.log(`  faults ${wrong.length}`, wrong.slice(0, 12).join('; '));
  console.log(`  differ by direction ${turned.length}`, turned.slice(0, 8).join('; '));
  const top = far.sort((a, b) => b.r - a.r).slice(0, 14);
  console.log('  longest way round:', top.map((x) => `${x.r.toFixed(1)} ${x.t}`).join('; '));
}

/* Every exact centre to its own district town, by road. */
{
  const wrong: string[] = [];
  const far: { r: number; t: string }[] = [];
  let local = 0;
  for (const c of centres) {
    const b = town(c.district_id);
    const p = planTrip(net, 'road', c, b);
    const label = `${c.name} (${name.get(c.district_id)}, ${c.upazila})`;
    if (!isPlan(p)) {
      if (p.none !== 'same') wrong.push(`${label}: ${p.none}`);
      continue;
    }
    if (p.legs.some((l) => l.kind === 'local' && l.km > 5 * 1.3)) local++;
    faults(p, c, b).forEach((f) => wrong.push(`${label}: ${f}`));
    if (crow(c, b) > 5)
      far.push({ r: p.km / crow(c, b), t: `${label} ${n0(p.km)}/${n0(crow(c, b))}` });
  }
  console.log(`\ncentres: ${centres.length}, over 5 km from a mapped road: ${local}`);
  console.log(`  faults ${wrong.length}`, wrong.slice(0, 12).join('; '));
  const top = far.sort((a, b) => b.r - a.r).slice(0, 20);
  console.log('  longest way round:', top.map((x) => `${x.r.toFixed(1)} ${x.t}`).join('; '));
}

/* Against the published distances: the closest published way for each pair. */
{
  const pairs = new Map<string, (typeof PUBLISHED)[number][]>();
  for (const r of PUBLISHED) {
    const k = [r[1], r[2]].sort().join();
    pairs.set(k, [...(pairs.get(k) ?? []), r]);
  }
  const rows = [...pairs.values()].map((rs) => {
    const p = planTrip(net, 'road', town(rs[0]![1]), town(rs[0]![2]));
    const km = isPlan(p) ? p.km : Infinity;
    const r = rs.slice().sort((a, b) => Math.abs(a[3] - km) - Math.abs(b[3] - km))[0]!;
    return { d: km / r[3] - 1, t: `${name.get(r[1])}-${name.get(r[2])} ${n0(km)}/${r[3]}` };
  });
  const off = rows.map((r) => Math.abs(r.d)).sort((a, b) => a - b);
  const pct = (v: number) => `${(100 * v).toFixed(0)}%`;
  console.log(
    `\npublished: ${rows.length} pairs, half within ${(100 * off[off.length >> 1]!).toFixed(1)}%,`,
    `${off.filter((v) => v < 0.1).length} within 10%`,
  );
  const long = rows.filter((r) => r.d > 0.07).sort((a, b) => b.d - a.d);
  console.log('  ours longer:', long.map((r) => `+${pct(r.d)} ${r.t}`).join('; '));
  const short = rows.sort((a, b) => a.d - b.d).slice(0, 12);
  console.log('  ours shorter:', short.map((r) => `${pct(r.d)} ${r.t}`).join('; '));
}
console.log(`\n${n0((performance.now() - started) / 1000)} s, slowest trip ${n0(slowest)} ms`);

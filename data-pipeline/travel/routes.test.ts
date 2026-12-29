// Guards the key trips against a rebuilt network or a changed planner. Published distances come from
// the bus fare chart named in published.ts; the full check is audit.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  isPlan,
  planTrip,
  readNetwork,
  type Mode,
  type TravelFile,
} from '../../src/lib/travel/index.ts';

const net = readNetwork(JSON.parse(readFileSync('public/geo/travel.json', 'utf8')) as TravelFile);
const town = (id: string) => ({ x: net.towns[id]![0], y: net.towns[id]![1], town: id });
const trip = (mode: Mode, a: string, b: string) => planTrip(net, mode, town(a), town(b));
const ferries = (a: string, b: string) => {
  const p = trip('road', a, b);
  return isPlan(p) ? p.legs.filter((l) => l.kind === 'ferry').map((l) => l.name) : ['none'];
};

describe('road distances', () => {
  it.each([
    ['Dhaka-Chattogram', '26', '15', 242],
    ["Dhaka-Cox's Bazar", '26', '22', 396],
    ['Dhaka-Sylhet', '26', '91', 245],
    ['Dhaka-Rajshahi', '26', '81', 247],
    ['Dhaka-Rangpur', '26', '85', 308],
    ['Dhaka-Dinajpur', '26', '27', 330],
    ['Dhaka-Panchagarh', '26', '77', 424],
    ['Dhaka-Bogura', '26', '10', 191],
    ['Dhaka-Mymensingh', '26', '61', 116],
    ['Dhaka-Barishal', '26', '06', 171],
    ['Dhaka-Patuakhali', '26', '78', 210],
    ['Dhaka-Barguna', '26', '04', 246],
    ['Dhaka-Satkhira', '26', '87', 254],
    ['Dhaka-Cumilla', '26', '19', 102],
    ['Dhaka-Feni', '26', '30', 149],
    ['Dhaka-Rangamati', '26', '84', 307],
    ['Dhaka-Bandarban', '26', '03', 318],
    ['Barishal-Jashore', '06', '41', 164],
    ['Khulna-Bogura', '47', '10', 295],
    ['Chattogram-Rajshahi', '15', '81', 490],
    ['Mymensingh-Dinajpur', '61', '27', 323],
    ['Rajshahi-Rangpur', '81', '85', 221],
  ])('%s', (_name, a, b, km) => {
    const p = trip('road', a, b);
    expect(isPlan(p) && Math.abs(p.km / km - 1) < 0.08).toBe(true);
  });
});

describe('crossings', () => {
  it('takes the bridges, not the old ferries', () => {
    expect(ferries('26', '06')).toEqual([]);
    expect(ferries('26', '10')).toEqual([]);
  });
  it('reaches Bhola by ferry', () => {
    expect(ferries('26', '09').length).toBeGreaterThan(0);
  });
});

describe('trips that make no sense', () => {
  it('is not offered by rail or river when it goes far round', () => {
    expect(trip('rail', '13', '54')).toEqual({ none: 'far-rail' });
    expect(isPlan(trip('river', '26', '59'))).toBe(false);
  });
});

it('starts and ends at the place itself', () => {
  for (const [mode, end] of [
    ['road', '15'],
    ['rail', '15'],
    ['river', '13'],
  ] as const) {
    const p = trip(mode, '26', end);
    if (!isPlan(p)) throw new Error(mode);
    const [a, b] = [town('26'), town(end)];
    expect(Math.hypot(p.line[0]! - a.x, p.line[1]! - a.y)).toBeLessThan(0.1);
    expect(
      Math.hypot(p.line[p.line.length - 2]! - b.x, p.line[p.line.length - 1]! - b.y),
    ).toBeLessThan(0.1);
  }
});

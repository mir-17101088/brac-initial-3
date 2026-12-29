// On the real map files: the great bridges are noticed, and the Daulatdia ferry is offered where
// it still makes sense.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import {
  bridgeOn,
  isPlan,
  planTrip,
  readNetwork,
  type TravelFile,
} from '../../src/lib/travel/index.ts';

const net = readNetwork(JSON.parse(readFileSync('public/geo/travel.json', 'utf8')) as TravelFile);
const town = (id: string) => ({ x: net.towns[id]![0], y: net.towns[id]![1], town: id });
function trip(a: string, b: string) {
  const plan = planTrip(net, 'road', town(a), town(b));
  if (!isPlan(plan)) throw new Error('no road');
  return bridgeOn(net, plan, town(a), town(b));
}

test('Rajbari to Dhaka: over the Padma bridge, or by the Daulatdia ferry', () => {
  const b = trip('82', '26');
  expect(b?.name).toBe('পদ্মা সেতু');
  expect(b?.ferry?.legs.find((l) => l.kind === 'ferry')?.name).toBe('দৌলতদিয়া–পাটুরিয়া');
});

test('Dhaka to Bogura: over the Jamuna bridge, no ferry worth naming', () => {
  expect(trip('26', '10')).toEqual({ name: 'যমুনা সেতু' });
});

test('Dhaka to Chattogram crosses neither', () => {
  expect(trip('26', '15')).toBeNull();
});

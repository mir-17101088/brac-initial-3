import { expect, test } from 'vitest';
import { toLatLon, toMapUnits } from './project.ts';

// Two offices whose position is known both ways (GET /service-points/{id}).
test.each([
  [364.3, 693.2, 23.686926, 89.697044],
  [375.3, 925.2, 22.670306, 89.749699],
])('map units (%f, %f) are %f, %f', (x, y, lat, lon) => {
  const [a, b] = toLatLon(x, y);
  expect(a).toBeCloseTo(lat, 3);
  expect(b).toBeCloseTo(lon, 3);
  const [c, d] = toMapUnits(lat, lon);
  expect(c).toBeCloseTo(x, 0);
  expect(d).toBeCloseTo(y, 0);
});

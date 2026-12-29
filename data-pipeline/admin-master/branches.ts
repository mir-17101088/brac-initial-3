// The branches in BRAC's map file (KML), only for what their addresses say: each with the upazila whose
// outline holds its point. The KML's own District and Upazila are not used; their spellings differ.
import { distanceToPolygons, inBBox, pointInPolygons, type Position } from '../lib/geo.ts';
import { readText } from '../lib/io.ts';
import { parseKml, type KmlPlacemark } from '../lib/kml.ts';
import { SOURCES } from '../lib/paths.ts';
import { cpLength, nfc, squash } from '../lib/text.ts';
import type { UpazilaUnit } from '../lib/upazilas.ts';

export interface Branch {
  /** One line, NFC. */
  addressBn: string;
  /** True when the export may have cut the address. */
  addressTruncated: boolean;
  upazilaId: string;
  districtId: string;
}

/** The export cuts addresses at about 93 to 100 code points; 90 or more counts as possibly cut. */
const TRUNCATION_MIN = 90;

/** The unit that holds the point, else the nearest one. */
export function unitAt(p: Position, units: UpazilaUnit[]): UpazilaUnit {
  const inside = units.find((u) => inBBox(p, u.bbox) && pointInPolygons(p, u.polys));
  if (inside) return inside;
  const [first, ...rest] = units;
  if (!first) throw new Error('no upazila polygons');
  let best = first;
  let least = distanceToPolygons(p, first.polys);
  for (const u of rest) {
    const d = distanceToPolygons(p, u.polys);
    if (d < least) [best, least] = [u, d];
  }
  return best;
}

export function loadBranches(units: UpazilaUnit[], file: string = SOURCES.kml): Branch[] {
  return parseKml(readText(file)).map((pm: KmlPlacemark) => {
    if (!pm.point) throw new Error(`Placemark ${pm.index} "${pm.name}" has no point`);
    const unit = unitAt(pm.point, units);
    const address = squash(pm.data['Address'] ?? '');
    return {
      addressBn: nfc(address),
      addressTruncated: cpLength(address) >= TRUNCATION_MIN,
      upazilaId: unit.id,
      districtId: unit.districtId,
    };
  });
}

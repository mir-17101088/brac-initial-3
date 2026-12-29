// Loads upazila.json (595 BBS upazila / city-thana polygons) into typed records.
import {
  bboxOf,
  polygonsOf,
  type BBox,
  type MultiPolygonCoords,
  type PolygonGeometry,
} from './geo.ts';
import { readJson } from './io.ts';
import { SOURCES } from './paths.ts';

export interface UpazilaProps {
  Division: string;
  District: string;
  GeoCode: string;
  Upazila: string;
  Area: number;
  CntLat: number;
  CntLong: number;
}

export interface UpazilaFeatureCollection {
  type: 'FeatureCollection';
  features: { type: 'Feature'; properties: UpazilaProps; geometry: PolygonGeometry }[];
}

export interface UpazilaUnit {
  /** 8-digit GeoCode: division (2) + district (2) + 4 more digits. The contract's UpazilaId. */
  id: string;
  divisionId: string;
  districtId: string;
  divisionEn: string;
  districtEn: string;
  nameEn: string;
  areaKm2: number;
  polys: MultiPolygonCoords;
  bbox: BBox;
}

export function loadUpazilaCollection(file: string = SOURCES.upazilas): UpazilaFeatureCollection {
  return readJson<UpazilaFeatureCollection>(file);
}

export function toUnits(fc: UpazilaFeatureCollection): UpazilaUnit[] {
  return fc.features.map((f) => {
    const p = f.properties;
    const id = String(p.GeoCode);
    if (!/^[0-9]{8}$/.test(id)) throw new Error(`Unexpected GeoCode ${id} (${p.Upazila})`);
    const polys = polygonsOf(f.geometry);
    return {
      id,
      divisionId: id.slice(0, 2),
      districtId: id.slice(2, 4),
      divisionEn: p.Division.trim(),
      districtEn: p.District.trim(),
      nameEn: p.Upazila.trim(),
      areaKm2: p.Area,
      polys,
      bbox: bboxOf(polys),
    };
  });
}

export function loadUpazilas(file?: string): UpazilaUnit[] {
  return toUnits(loadUpazilaCollection(file));
}

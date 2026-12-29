// Where the pipeline reads and writes. Every step resolves paths through here.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PIPELINE_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const ROOT = path.dirname(PIPELINE_DIR);
export const SOURCES_DIR = path.join(PIPELINE_DIR, 'sources');
/** Results that later steps read; all committed. */
export const OUT_DIR = path.join(PIPELINE_DIR, 'out');
export const REPORTS_DIR = path.join(PIPELINE_DIR, 'reports');
export const FIXTURES_DIR = path.join(ROOT, 'mocks', 'fixtures');

export const SOURCES = {
  kml: path.join(SOURCES_DIR, 'BRAC Microfinance Branch Map.kml'),
  upazilas: path.join(SOURCES_DIR, 'upazila.json'),
} as const;

export const OUT = {
  adminMaster: path.join(OUT_DIR, 'admin-master.json'),
  geoDir: path.join(OUT_DIR, 'geo'),
} as const;

/** The sample server's files that the pipeline writes. */
export const SAMPLE = {
  areas: path.join(FIXTURES_DIR, 'admin-areas.json'),
  atlas: path.join(FIXTURES_DIR, 'atlas', 'atlas.json'),
  guides: path.join(FIXTURES_DIR, 'atlas', 'guides'),
  districtMaps: path.join(FIXTURES_DIR, 'geo', 'districts'),
} as const;

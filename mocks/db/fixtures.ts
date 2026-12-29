// The sample answers that the data pipeline writes to mocks/fixtures/ (data-pipeline/fixtures): the
// list of districts and upazilas, and one map file per district. They load lazily, so the browser
// fetches only what the app asks for. The atlas/ folder is read by atlas-files.ts.
const loaders = import.meta.glob<unknown>(
  ['../fixtures/admin-areas.json', '../fixtures/geo/districts/*.json'],
  { import: 'default' },
);
const PREFIX = '../fixtures/';

/** File names, relative to mocks/fixtures/, laid out like the addresses. */
export const FILES = {
  adminAreas: 'admin-areas.json',
  geoDistrict: (id: string) => `geo/districts/${id}.json`,
} as const;

/**
 * The 64 district ids, sorted. From the names of the map files, because reading admin-areas.json here
 * would put 140 KB in front of the demo's first answer; a test holds the two against each other.
 */
export const DISTRICT_IDS: readonly string[] = Object.keys(loaders)
  .flatMap((p) => /\/districts\/(\d{2})\.json$/.exec(p)?.[1] ?? [])
  .sort();

export function hasFixture(file: string): boolean {
  return Object.prototype.hasOwnProperty.call(loaders, PREFIX + file);
}

/** A fresh deep copy (JSON modules are shared, so the db never changes the module itself). */
export function loadFixture(file: string): Promise<unknown> {
  const load = hasFixture(file) ? loaders[PREFIX + file] : undefined;
  if (!load) return Promise.reject(new Error(`mock db: no fixture ${file}`));
  return load().then((v) => JSON.parse(JSON.stringify(v)) as unknown);
}

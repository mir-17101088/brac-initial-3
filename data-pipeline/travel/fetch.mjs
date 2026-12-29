// Downloads the OpenStreetMap extracts the travel map is built from (Overpass API) into
// .cache/osm/ (not committed: ~115 MB). Run: node data-pipeline/travel/fetch.mjs [name...]
// Data © OpenStreetMap contributors, ODbL 1.0. The app shows that credit on every map.
import { mkdir, writeFile } from 'node:fs/promises';

const AREA = 'area["ISO3166-1"="BD"][admin_level=2]->.bd;';
const QUERIES = {
  roads: `way["highway"~"^(motorway|trunk|primary|secondary)$"](area.bd);out tags geom qt;`,
  rail: `(way["railway"="rail"][!"service"](area.bd);node["railway"~"^(station|halt)$"](area.bd););out geom;`,
  ferry: `(way["route"="ferry"](area.bd);relation["route"="ferry"](area.bd);node["amenity"="ferry_terminal"](area.bd););out geom;`,
  rivers: `way["waterway"="river"](area.bd)(if:length()>1500);out tags geom qt;`,
  // every piece of river in the south, where launches run (short pieces join the long ones)
  southrivers: `way["waterway"~"^(river|canal|tidal_channel)$"](21.9,89.95,23.1,91.2);out tags geom qt;`,
  // `out geom`, not `out tags geom`: outlines of the great rivers are relations and need their members
  water: `(way["natural"="water"](area.bd)(if:length()>9000);relation["natural"="water"](area.bd)(if:length()>15000);way["waterway"="riverbank"](area.bd)(if:length()>9000););out geom qt;`,
  forest: `(wr["natural"="wood"](area.bd)(if:length()>25000);wr["landuse"="forest"](area.bd)(if:length()>25000);wr["natural"="wetland"]["wetland"="mangrove"](area.bd)(if:length()>25000););out geom qt;`,
  places: `node["place"~"^(city|town)$"](area.bd);out body qt;`,
};
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(QUERIES);
await mkdir('.cache/osm', { recursive: true });
for (const name of names) {
  const body = new URLSearchParams({
    data: `[out:json][timeout:280][maxsize:1200000000];${AREA}${QUERIES[name]}`,
  });
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    body,
    headers: { 'User-Agent': 'map-data-build/1.0' },
  });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const text = await res.text();
  await writeFile(`.cache/osm/${name}.json`, text);
  console.log(name, (text.length / 1e6).toFixed(1), 'MB');
  await new Promise((r) => setTimeout(r, 5000)); // be gentle with the shared server
}

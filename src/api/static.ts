// Public map files built by data-pipeline/travel (OpenStreetMap data, no BRAC data, no sign-in):
// /geo/water.json for the country view, /geo/base.json close up, /geo/travel.json for journeys. And from
// data-pipeline/upazilas: /geo/upazilas.json, which upazilas touch each other.
export async function getMapFile<T>(name: 'water' | 'base' | 'travel' | 'upazilas'): Promise<T> {
  // eslint-disable-next-line no-restricted-globals -- static files, outside the API client
  const res = await fetch(`${import.meta.env.BASE_URL}geo/${name}.json`);
  if (!res.ok) throw new Error(`Map file ${name}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** One sourced fact for a district's page. */
export interface PlaceFact {
  /** `people` for the introduction, `work` for the context, `see` for places and food. */
  part: 'people' | 'work' | 'see';
  text: string;
  source: string;
  url: string;
}
/** What is known of a district apart from BRAC's own text (data-pipeline/district-pages). */
export interface Place {
  /** The great rivers that run along or through it. */
  rivers: string[];
  /** Null where a line is closed or still being built. */
  rail: boolean | null;
  /** It borders on another country. */
  border: boolean;
  /** From Dhaka in a straight line; null for Dhaka itself. */
  dhaka: { km: number; side: string } | null;
  facts: PlaceFact[];
}
/** /places/<district id>.json: static, from public sources, no sign-in. */
export async function getPlace(id: string): Promise<Place> {
  // eslint-disable-next-line no-restricted-globals -- static files, outside the API client
  const res = await fetch(`${import.meta.env.BASE_URL}places/${id}.json`);
  if (!res.ok) throw new Error(`Place ${id}: HTTP ${res.status}`);
  return (await res.json()) as Place;
}

// The mock API's stateful in-memory store: the one source of the demo's behaviour. Seeded from
// mocks/fixtures/:
//
// - every sample file is a document, loaded on first use and then kept as state, so a change by a
//   handler is seen by every later read until reset();
// - settings per person (PATCH /me/prefs);
// - named collections for feature handlers (uploads, accounts and so on), created on first use from
//   a seed function and dropped by reset().
//
// One db per JavaScript context: the browser, each Vitest file and the HTTP server each hold their
// own. Tests call reset() between cases (mocks/node.ts does it in useMockApi()).
import type { Schema } from '../../src/api/types.ts';
import { DISTRICT_IDS, hasFixture, loadFixture } from './fixtures.ts';
import { DEFAULT_PREFS, PERSONAS, type PersonaId } from './personas.ts';

export { FILES } from './fixtures.ts';
export {
  authorizationFor,
  isPersonaId,
  MOCK_TOKEN_PREFIX,
  PERSONA_IDS,
  PERSONAS,
  personaFromAuthorization,
  type Persona,
  type PersonaId,
} from './personas.ts';

type Prefs = Schema<'Prefs'>;
type PrefsUpdate = Schema<'PrefsUpdate'>;

export interface MockDb {
  /** The 64 district ids (2-digit BBS codes), sorted. */
  districtIds(): readonly string[];
  isDistrict(id: string): boolean;
  /**
   * The current state of a fixture file: loaded on first use, then the same object for every
   * later call until reset(). Null when there is no such fixture. Mutate it to change state.
   */
  doc<T = unknown>(file: string): Promise<T | null>;
  /** A copy of the persona's preferences. */
  prefs(persona: string): Prefs;
  /** Applies a (validated) update and returns the full preferences. */
  updatePrefs(persona: string, update: PrefsUpdate): Prefs;
  /** Named state for feature handlers, created by `seed` on first use, dropped by reset(). */
  collection<T>(name: string, seed: () => T): T;
  /** Back to the fixtures: drops loaded documents, preferences and collections. */
  reset(): void;
}

export function createDb(): MockDb {
  let docs = new Map<string, Promise<unknown>>();
  let prefs = new Map<string, Prefs>();
  const first = (id: string): Prefs => PERSONAS[id as PersonaId]?.prefs ?? DEFAULT_PREFS;
  let collections = new Map<string, unknown>();
  const districtSet = new Set(DISTRICT_IDS);

  return {
    districtIds: () => DISTRICT_IDS,
    isDistrict: (id) => districtSet.has(id),
    doc<T>(file: string): Promise<T | null> {
      if (!hasFixture(file)) return Promise.resolve(null);
      let p = docs.get(file);
      if (!p) {
        p = loadFixture(file);
        docs.set(file, p);
      }
      return p as Promise<T>;
    },
    prefs(persona) {
      return { ...(prefs.get(persona) ?? first(persona)) };
    },
    updatePrefs(persona, update) {
      const next: Prefs = { ...(prefs.get(persona) ?? first(persona)) };
      if (update.lang !== undefined) next.lang = update.lang;
      if (update.theme !== undefined) next.theme = update.theme;
      if (update.data_saver !== undefined) next.data_saver = update.data_saver;
      if (update.footprint_visibility !== undefined) {
        next.footprint_visibility = update.footprint_visibility;
      }
      if (update.email_notifications !== undefined) {
        next.email_notifications = update.email_notifications;
      }
      prefs.set(persona, next);
      return { ...next };
    },
    collection<T>(name: string, seed: () => T): T {
      if (!collections.has(name)) collections.set(name, seed());
      return collections.get(name) as T;
    },
    reset() {
      docs = new Map();
      prefs = new Map();
      collections = new Map();
    },
  };
}

/** The db every handler shares in this JavaScript context. */
export const db: MockDb = createDb();
